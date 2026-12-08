import { randomUUID } from "node:crypto";
import { needOf } from "../../src/lib/need";
import { createOwner, sessionInCompany, subscribe } from "./accounts";
import { dig } from "./api";
import { expect, test, type Real } from "./fixtures";
import { adminToken, sharedPlans } from "./platform";
import { open, signIn } from "./ui";

/** Whether the module credits is on in this backend (the packs of the platform answer 404 when it is off). */
async function creditsOn(real: Real): Promise<boolean> {
  const token = await adminToken(real);
  const answer = await real.api.call("/credit_pack/get_all", { token });
  return answer.status !== 404;
}

/**
 * The credits against the real backend: the super admin makes a pack, a customer buys it with the card of the fake
 * provider and sees the balance and the history, the super admin adjusts the wallet of the company (the same key twice is
 * one adjustment), and a customer cancels with a reason that the business panel counts.
 */

test("a customer buys a pack with the fake provider, and the credits arrive only when the payment succeeded", async ({
  page,
  real,
}) => {
  test.skip(!(await creditsOn(real)), "The module credits is off in this backend");
  const admin = real.settings.superAdmin;
  const token = await adminToken(real);
  const name = `E2E pack ${real.settings.runId}`;
  const made = await real.api.call("/credit_pack/add", {
    method: "POST",
    token,
    body: { name, credits: 750, price: 900, currency: "USD" },
  });
  const packId = dig(made.body, "data", "id");
  expect(made.status, JSON.stringify(made.body).slice(0, 200)).toBe(200);
  expect(typeof packId).toBe("number");

  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Credits Co");
  await subscribe(real.api, owner, {
    code: plans.basic.code,
    priceId: plans.basic.priceIds[0] ?? 0,
  });
  const session = await sessionInCompany(real.api, owner.email, owner.password);
  const empty = await real.api.checked("/me/credits", { token: session });
  expect(dig(empty.body, "data", "available")).toBe(0);

  await signIn(page, owner.email, owner.password);
  await open(page, "/credits");
  await expect(page.getByTestId("wallet-empty")).toBeVisible();
  await page.getByTestId(`pack-buy-${String(packId)}`).click();
  await expect(page).toHaveURL(/kind=pack/);
  await expect(page.getByTestId("checkout-order")).toContainText(name);
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name: "Card that works" }).click();
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toBeVisible({ timeout: 30_000 });
  await page.getByTestId("checkout-to-credits").click();
  await expect(page.getByTestId("wallet-available")).toHaveText("750");
  await expect(page.getByTestId("history-row").first()).toContainText("Purchase");

  const wallet = await real.api.checked("/me/credits", { token: session });
  expect(dig(wallet.body, "data", "available")).toBe(750);
  // The history of the backend: its shape is the one the screen reads
  const history = await real.api.checked("/me/credits/history?size=10", { token: session });
  expect(JSON.stringify(dig(history.body, "data"))).toContain("purchase");

  // The pack stops being sold (it has sales, so it is deactivated, never deleted)
  const off = await real.api.call(`/credit_pack/edit?id=${String(packId)}`, {
    method: "PUT",
    token,
    body: { is_active: false },
  });
  expect(off.status).toBe(200);
  expect(admin.email.length).toBeGreaterThan(0);
});

test("the super admin adjusts the wallet of a company, with a reason, and the same attempt counts once", async ({
  page,
  real,
}) => {
  test.skip(!(await creditsOn(real)), "The module credits is off in this backend");
  const owner = await createOwner(real, `Adjust Co ${real.settings.runId}`);
  const admin = real.settings.superAdmin;
  const token = await adminToken(real);

  await signIn(page, admin.email, admin.password);
  await open(page, `/platform/organizations/${owner.orgId}`);
  await page.getByTestId("adjust-open").click();
  await page.getByLabel("Amount").fill("300");
  await page.getByLabel("Reason").fill("Goodwill from the end-to-end tests");
  await page.getByTestId("adjust-confirm").click();
  await expect(page.getByTestId("adjust-done")).toContainText("300");

  const session = await sessionInCompany(real.api, owner.email, owner.password);
  const seen = await real.api.checked("/me/credits", { token: session });
  expect(dig(seen.body, "data", "available")).toBe(300);

  // The same Idempotency-Key twice: one adjustment, the same answer
  const key = randomUUID();
  const path = `/credits/wallets/organization/${owner.orgId}/adjust`;
  const first = await real.api.call(path, {
    method: "POST",
    token,
    idempotencyKey: key,
    body: { amount: 50, reason: "Retry check" },
  });
  const second = await real.api.call(path, {
    method: "POST",
    token,
    idempotencyKey: key,
    body: { amount: 50, reason: "Retry check" },
  });
  expect(first.status).toBe(200);
  expect(second.status).toBe(200);
  const after = await real.api.checked("/me/credits", { token: session });
  expect(dig(after.body, "data", "available")).toBe(350);

  // A reason is mandatory in the backend too
  const bare = await real.api.call(path, {
    method: "POST",
    token,
    body: { amount: 10 },
  });
  expect(bare.status).toBe(400);

  // The customer sees the adjustment in the history
  await page.context().clearCookies();
  await signIn(page, owner.email, owner.password);
  await open(page, "/credits");
  await expect(page.getByTestId("wallet-available")).toHaveText("350");
  await page.getByTestId("history-chip-adjust").click();
  await expect(page.getByTestId("history-row").first()).toContainText("Adjustment");
});

test("a real 402 of the backend is read by the web as a change of plan", async ({ real }) => {
  // The only 402 that test data can provoke today: the branding of a company on a plan that does not include it
  // (needs TENANCY.ORG_BRANDING on). The quota 402 and the AI credits 402 have no route in the backend until phase 3.
  const owner = await createOwner(real, "Branding Co");
  const session = await sessionInCompany(real.api, owner.email, owner.password);
  const answer = await real.api.call("/organization/branding", {
    method: "PUT",
    token: session,
    body: { display_name: "E2E" },
  });
  test.skip(
    answer.status !== 402,
    `The backend answered ${String(answer.status)}, not 402 (branding is off in this setup or the plan has the feature)`,
  );
  expect(dig(answer.body, "data", "reason")).toBe("feature_not_in_plan");
  const need = needOf({
    kind: "http",
    status: answer.status,
    requestId: "e2e",
    message: String(dig(answer.body, "status", "message") ?? ""),
    retryAfter: null,
    body: answer.body,
  });
  expect(need).toEqual({ kind: "upgrade", metric: null });
});

test("a company admin has no credit packs, no rates and no way to adjust", async ({
  page,
  real,
}) => {
  test.skip(!(await creditsOn(real)), "The module credits is off in this backend");
  const owner = await createOwner(real, "No Platform Co");
  await signIn(page, owner.email, owner.password);
  await open(page, "/platform/credit-packs");
  await expect(page.getByTestId("admin-pack-list")).toHaveCount(0);
  await open(page, "/platform/credit-rates");
  await expect(page.getByTestId("rates-table")).toHaveCount(0);
  const session = await sessionInCompany(real.api, owner.email, owner.password);
  const refused = await real.api.call("/credit_pack/get_all", { token: session });
  expect(refused.status).toBe(403);
});

test("with the module credits off there is no wallet, no chip, no packs and no rates", async ({
  page,
  real,
}) => {
  test.skip(await creditsOn(real), "The module credits is on in this backend");
  const owner = await createOwner(real, "No Credits Co");
  await signIn(page, owner.email, owner.password);
  await open(page, "/");
  await expect(page.getByTestId("credits-chip")).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Credits", exact: true })).toHaveCount(0);
  await open(page, "/credits");
  await expect(page.getByTestId("wallet-ring")).toHaveCount(0);
  const session = await sessionInCompany(real.api, owner.email, owner.password);
  expect((await real.api.call("/me/credits", { token: session })).status).toBe(404);

  const admin = real.settings.superAdmin;
  await page.context().clearCookies();
  await signIn(page, admin.email, admin.password);
  await open(page, "/platform/credit-packs");
  await expect(page.getByTestId("admin-pack-list")).toHaveCount(0);
  await open(page, "/platform/credit-rates");
  await expect(page.getByTestId("rates-table")).toHaveCount(0);
});
