import { encodeNeed, needOf, NEED_COOKIE } from "../../src/lib/need";
import { createOwner } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { charges, expectPaid, payWithCard, sessionIn, tail, usd } from "./journey";
import { adminToken } from "./platform";
import { open, otherDevice, signIn } from "./ui";

/**
 * An action that costs credits (`/examples/credits/product-description` of the backend): the platform sets its price, the customer
 * sees it before using it, without balance the action is refused and the sheet offers to buy, and after buying a pack the
 * same action works. No screen of the template runs the action, so the test calls it and hands the refusal to the browser
 * with the note the web itself leaves after a refused call (`src/lib/need`).
 */
const CODE = "product_description";
const COST = 7;
const PACK = { credits: 40, price: 600 };

test("an action has a price, without credits it is refused, and after buying a pack it works", async ({
  page,
  browser,
  real,
  guard,
}) => {
  const { api } = real;
  const token = await adminToken(real);
  const listed = await api.call("/credit_action_price/get_all", { token });
  test.skip(listed.status === 404, "The module credits is off in this backend");
  const rows = dig(listed.body, "data");
  const price = (Array.isArray(rows) ? (rows as unknown[]) : []).find(
    (row) => dig(row, "code") === CODE,
  );
  const [id, original, name] = ["id", "credits", "name"].map((key) => dig(price, key));
  if (typeof id !== "number" || typeof original !== "number" || typeof name !== "string")
    throw new Error("The backend has no action with a price");
  const packName = `E2E pack ${tail()}`;
  const made = await api.call("/credit_pack/add", {
    method: "POST",
    token,
    body: { name: packName, ...PACK, currency: "USD" },
  });
  const packId = String(dig(made.body, "data", "id"));
  expect(made.status).toBe(200);

  try {
    // The platform changes the price on its screen
    const platform = await otherDevice(browser, real.settings.webOrigin);
    guard.watch(platform.context());
    const admin = real.settings.superAdmin;
    await signIn(platform, admin.email, admin.password);
    await open(platform, "/platform/credit-prices");
    const row = platform.getByTestId(`price-row-${CODE}`);
    await row.getByRole("button").first().click();
    await platform
      .getByRole("dialog")
      .getByLabel("Credits it costs", { exact: true })
      .fill(String(COST));
    await platform.getByTestId("price-save").click();
    await expect(platform.getByRole("dialog")).toHaveCount(0);
    await expect(row).toContainText(String(COST));
    await platform.context().close();

    // The customer reads what it costs before using it
    const owner = await createOwner(real, "Describe Co");
    await signIn(page, owner.email, owner.password);
    await open(page, "/credits");
    await expect(page.getByTestId(`action-price-${CODE}`)).toContainText(`${COST} credits`);
    await expect(page.getByTestId("wallet-empty")).toBeVisible();

    // Without balance: refused, nothing is charged, and the sheet says what is missing
    const session = await sessionIn(api, owner.email, owner.orgId);
    const run = () =>
      api.call("/examples/credits/product-description", { method: "POST", token: session });
    const refused = await run();
    expect(refused.status).toBe(402);
    const need = needOf({
      kind: "http",
      status: refused.status,
      requestId: "e2e",
      message: null,
      retryAfter: null,
      body: refused.body,
    });
    expect(need).toEqual({ kind: "credits", cost: COST, available: 0 });
    if (need === null) return;
    await page.context().addCookies([
      {
        name: NEED_COOKIE,
        value: encodeNeed(need),
        url: real.settings.webOrigin,
        sameSite: "Lax",
      },
    ]);
    await open(page, "/org/members");
    const sheet = page.getByRole("dialog", { name: "You need more credits" });
    await expect(sheet).toContainText(`This action costs ${COST} credits and you have 0.`);
    await expect(sheet.getByTestId("need-sheet-credits")).toBeVisible();
    expect(await charges(api, session)).toEqual([]);

    // It buys and goes on
    await page.getByTestId("need-action").click();
    await expect(page).toHaveURL(/\/credits/);
    await page.getByTestId(`pack-buy-${packId}`).click();
    await expect(page.getByTestId("checkout-order")).toContainText(packName);
    await expect(page.getByTestId("checkout-total")).toContainText(usd(PACK.price));
    await payWithCard(page);
    await expect(page.getByTestId("checkout-success")).toBeVisible({ timeout: 30_000 });
    await expectPaid(api, session, [PACK.price]);
    const done = await run();
    expect(done.status).toBe(200);
    expect(dig(done.body, "data", "credits")).toBe(COST);
    await open(page, "/credits");
    await expect(page.getByTestId("wallet-available")).toHaveText(String(PACK.credits - COST));
    await expect(page.getByTestId("history-row").first()).toContainText(name);
  } finally {
    // The price is of the whole platform: the next test finds the one that was there
    const last = await adminToken(real);
    await api.call(`/credit_action_price/edit?id=${id}`, {
      method: "PUT",
      token: last,
      body: { credits: original },
    });
    await api.call(`/credit_pack/edit?id=${packId}`, {
      method: "PUT",
      token: last,
      body: { is_active: false },
    });
  }
});
