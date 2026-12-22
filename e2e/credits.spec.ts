import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  inLanguage,
  open,
  overflow,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
  visible,
} from "./helpers";

const SINGLE = "user:ana.client@example.com";
const COMPANY = "organization:org-1";
const PLATFORM = "sue.super@example.com";

/** What the mock does next with the wallets: `on`, `owner` + `balance`/`reserved`/`expiring`/`history`/`lastPack`, `refuse`. */
const credits = async (request: APIRequestContext, data: Record<string, unknown>) =>
  (await request.post(`${E2E.mockUrl}/__credits`, { data })).json() as Promise<{
    credits: { on: boolean; adjustsApplied: number };
  }>;

const billing = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__billing`, { data });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the wallet of the customer", () => {
  test("an empty wallet explains itself, and a bought pack arrives only when the payment succeeded", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false });
    // The copy of the prices lives on the disk: the one of the run before may offer other ways to pay
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await expect(page.getByTestId("wallet-empty")).toContainText("no credits yet");
    await expect(page.getByTestId("wallet-available")).toHaveText("0");
    await expect(page.getByTestId("history-table")).toHaveCount(0);

    // The inactive pack is not offered
    await expect(page.getByTestId("pack-list").getByRole("listitem")).toHaveCount(3);
    await page.getByTestId("pack-buy-1").click();
    await expect(page).toHaveURL(/\/billing\/checkout\?kind=pack&price=1/);
    await expect(page.getByTestId("checkout-order")).toContainText("Starter");
    await expect(page.getByTestId("checkout-order")).toContainText("500");

    // A declined card gives nothing
    await page.getByTestId("test-cards").getByRole("combobox").click();
    await page.getByRole("option", { name: "Card that is declined" }).click();
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("checkout-failed")).toContainText("The card was declined");
    await open(page, "/credits");
    await expect(page.getByTestId("wallet-available")).toHaveText("0");

    await page.getByTestId("pack-buy-1").click();
    await page.getByTestId("test-cards").getByRole("combobox").click();
    await page.getByRole("option", { name: "Card that works" }).click();
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("checkout-success")).toBeVisible();
    await page.getByTestId("checkout-to-credits").click();
    await expect(page).toHaveURL(/\/credits$/);
    await expect(page.getByTestId("wallet-available")).toHaveText("500");
    await expect(page.getByTestId("history-row")).toHaveCount(1);
    await expect(page.getByTestId("history-row")).toContainText("Purchase");
    // What the purchase cost is in the history, and the row opens its detail with the receipt
    await expect(page.getByTestId("history-paid")).toContainText("$");
    await page.getByTestId("history-row").click();
    await expect(page.getByTestId("history-detail")).toContainText("Visa •••• 4242");
    await expect(page.getByTestId("history-receipt-pdf")).toHaveAttribute(
      "href",
      /\/billing\/receipts\/\d+\/pdf$/,
    );
    await page.keyboard.press("Escape");
    // The balance chip of the top bar follows
    await expect(visible(page, "link", "Credits: 500").first()).toBeVisible();
  });

  test("the ring tells free, expiring and reserved credits, and the history pages and filters", async ({
    page,
    request,
  }) => {
    await credits(request, {
      owner: SINGLE,
      balance: 1000,
      reserved: 200,
      expiring: [{ credits: 300, days: 5 }],
      history: 25,
    });
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await expect(page.getByTestId("wallet-available")).toHaveText("800");
    await expect(page.getByTestId("wallet-free")).toHaveText("500");
    await expect(page.getByTestId("wallet-expiring")).toHaveText("300");
    await expect(page.getByTestId("wallet-reserved")).toHaveText("200");
    await expect(page.getByTestId("wallet-expiry")).toContainText("300");

    // What was only kept apart while the AI worked and came back is left out: 19 of the 25 movements, in two pages
    await expect(page.getByTestId("history-row")).toHaveCount(10);
    await expect(page.getByTestId("history-page")).toContainText("1 of 2");
    await page.getByTestId("history-next").click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByTestId("history-row")).toHaveCount(9);
    await expect(page.getByTestId("history-next")).toHaveCount(0);
    await expect(page.getByTestId("history-table")).not.toContainText(/Reserve|Release/);

    // Its own chip still finds them
    await page.getByTestId("history-chip-reserve").click();
    await expect(page).toHaveURL(/type=reserve/);
    await expect(page.getByTestId("history-row")).toHaveCount(3);
    for (const row of await page.getByTestId("history-row").all())
      await expect(row).toContainText("Reserve");

    // A type chip filters and explains the type
    await page.getByTestId("history-chip-consume").click();
    await expect(page).toHaveURL(/type=consume/);
    await expect(page.getByTestId("history-type-help")).toContainText("spent by an AI call");
    const rows = page.getByTestId("history-row");
    await expect(rows.first()).toContainText("Use");
    for (const row of await rows.all()) await expect(row).toContainText("Use");
    await page.getByTestId("history-chip-all").click();
    await expect(page).not.toHaveURL(/type=/);
  });

  test("the wallet of a company is read by the members and bought by the owner only", async ({
    page,
    request,
  }) => {
    await credits(request, { owner: COMPANY, balance: 100 });
    await signIn(page, "mia.member@example.com");
    await open(page, "/credits");
    await expect(page.getByTestId("wallet-available")).toHaveText("100");
    await expect(page.getByTestId("packs-read-only")).toBeVisible();
    await expect(page.getByTestId("pack-buy-1")).toHaveCount(0);

    await page.context().clearCookies();
    await signIn(page, USERS.owner);
    await open(page, "/credits");
    await expect(page.getByTestId("pack-buy-1")).toBeVisible();
  });

  test("without the module there is no wallet, no chip and no way in", async ({
    page,
    request,
  }) => {
    await credits(request, { on: false });
    await signIn(page, USERS.client);
    await expect(page.getByTestId("credits-chip")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Credits", exact: true })).toHaveCount(0);
    await page.goto("/credits");
    await expect(page.getByTestId("wallet-ring")).toHaveCount(0);
    await expect(page.getByTestId("history")).toHaveCount(0);
  });

  test("with no billing the packs cannot be bought but the wallet is still there", async ({
    page,
    request,
  }) => {
    await billing(request, { on: false });
    await credits(request, { owner: SINGLE, balance: 40 });
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await expect(page.getByTestId("wallet-available")).toHaveText("40");
    await expect(page.getByTestId("pack-buy-1")).toHaveCount(0);
  });
});

test.describe("the credits of the platform", () => {
  test("the packs and the rates are managed, and the rates say that phase 3 uses them", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/credit-packs");
    await expect(page.getByTestId("admin-pack-list")).toContainText("Starter");
    await expect(page.getByTestId("admin-pack-list")).toContainText("Inactive");
    await page.getByTestId("pack-new").click();
    await page.getByLabel("Name", { exact: true }).fill("Mega");
    await page.getByLabel("Credits", { exact: true }).fill("9000");
    await page.getByLabel("Price", { exact: true }).fill("60.00");
    // The currency is chosen by its name, with search: nobody writes its code
    const currency = page.getByRole("combobox", { name: "Currency", exact: true });
    await expect(currency).toHaveText("US Dollar (USD)");
    await currency.click();
    await page.keyboard.type("euro");
    await page.getByRole("option", { name: "Euro (EUR)", exact: true }).click();
    await expect(currency).toHaveText("Euro (EUR)");
    await page.getByTestId("pack-save").click();
    await expect(
      page.getByTestId("admin-pack-list").getByRole("listitem").filter({ hasText: "Mega" }),
    ).toContainText("€");

    await open(page, "/platform/credit-rates");
    await expect(page.getByTestId("rates-notice")).toContainText("applies to the next calls");
    await expect(page.getByTestId("rate-row").first()).toBeVisible();
  });

  test("the price of an action is changed here, and the customer sees it in the wallet and the history", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/credit-prices");
    await expect(page.getByTestId("prices-where")).toBeVisible();
    const row = page.getByTestId("price-row-product_description");
    await expect(row).toContainText("5");
    await expect(page.getByTestId("price-row-share_link")).toContainText("Free");
    await row.getByRole("button").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel("Credits it costs", { exact: true }).fill("8.5");
    await expect(dialog.getByTestId("price-save")).toBeDisabled();
    await dialog.getByLabel("Credits it costs", { exact: true }).fill("8");
    await dialog.getByLabel("Name", { exact: true }).fill("Describe a product");
    await dialog.getByTestId("price-save").click();
    await expect(dialog).toHaveCount(0);
    await expect(row).toContainText("8");

    await credits(request, { owner: SINGLE, balance: 40 });
    await credits(request, { owner: SINGLE, spend: "product_description" });
    await page.context().clearCookies();
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await expect(page.getByTestId("action-price-product_description")).toContainText(
      "Describe a product",
    );
    await expect(page.getByTestId("action-price-product_description")).toContainText("8 credits");
    // What is free today is not in the list
    await expect(page.getByTestId("action-prices").getByRole("listitem")).toHaveCount(1);
    await expect(page.getByTestId("history-row").first()).toContainText("Describe a product");
  });

  test("the prices fit in Japanese at 1366 and on a phone", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await inLanguage(page, "日本語", "ja");
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 844 });
      await open(page, "/platform/credit-prices");
      await expect(page.getByTestId("price-row-product_description")).toBeVisible();
      expect(await overflow(page), `${String(width)} px`).toBeLessThanOrEqual(0);
      await page.getByTestId("price-row-product_description").getByRole("button").click();
      await expect(page.getByTestId("price-save")).toBeVisible();
      expect(await overflow(page), `dialog ${String(width)} px`).toBeLessThanOrEqual(0);
    }
  });

  test("a wallet adjust needs a reason, shows the balance of the backend and the same attempt is applied once", async ({
    page,
    request,
  }) => {
    await credits(request, { owner: COMPANY, balance: 100 });
    await signIn(page, PLATFORM);
    await open(page, "/platform/organizations/org-1");
    await expect(page.getByTestId("credits-balance")).toContainText("100");
    await page.getByTestId("adjust-open").click();
    await page.getByLabel("Amount", { exact: true }).fill("250");
    // Without a reason it does not leave
    await page.getByTestId("adjust-confirm").click();
    await expect(page.getByText("Write the reason")).toBeVisible();
    await page.getByLabel("Reason", { exact: true }).fill("Goodwill after an outage");

    // The answer of the first attempt is lost on the way: pressing again is the same attempt (same key)
    let cut = true;
    await page.route(/\/platform\/organizations\/org-1/, async (route) => {
      const call = route.request();
      if (!cut || call.method() !== "POST" || call.headers()["next-action"] === undefined) {
        await route.continue();
        return;
      }
      cut = false;
      await route.fetch();
      await route.abort("connectionreset");
    });
    await page.getByTestId("adjust-confirm").click();
    await expect.poll(() => cut).toBe(false);
    await page.getByTestId("adjust-confirm").click();
    await expect(page.getByTestId("adjust-done")).toContainText("350");
    expect((await credits(request, {})).credits.adjustsApplied).toBe(1);
    await expect(page.getByTestId("credits-balance")).toContainText("350");

    // A new attempt (the dialog opened again) is a new adjust
    await page.getByTestId("adjust-open").click();
    await page.getByLabel("Amount", { exact: true }).fill("-50");
    await page.getByLabel("Reason", { exact: true }).fill("Correction");
    await page.getByTestId("adjust-confirm").click();
    await expect(page.getByTestId("adjust-done")).toContainText("300");
    expect((await credits(request, {})).credits.adjustsApplied).toBe(2);
  });

  test("a company admin has no packs, no rates and no adjust", async ({ page }) => {
    await signIn(page, USERS.owner);
    await page.goto("/platform/credit-packs");
    await expect(page.getByTestId("admin-pack-list")).toHaveCount(0);
    await page.goto("/platform/credit-prices");
    await expect(page.getByTestId("prices-table")).toHaveCount(0);
    await page.goto("/platform/credit-rates");
    await expect(page.getByTestId("rates-table")).toHaveCount(0);
    await expect(page.getByTestId("adjust-open")).toHaveCount(0);
  });
});

test.describe("looks and keyboard", () => {
  for (const theme of THEMES) {
    test(`the wallet passes axe in ${theme}`, async ({ page, request }) => {
      await credits(request, {
        owner: SINGLE,
        balance: 800,
        reserved: 100,
        expiring: [{ credits: 200, days: 4 }],
        history: 12,
      });
      await useTheme(page, theme);
      await signIn(page, USERS.client);
      await open(page, "/credits");
      await expect(page.getByTestId("wallet-ring")).toBeVisible();
      await expectNoViolations(page, `wallet ${theme}`);
    });

    test(`the platform screens pass axe in ${theme}`, async ({ page }) => {
      await useTheme(page, theme);
      await signIn(page, USERS.superAdmin);
      for (const path of [
        "/platform/credit-packs",
        "/platform/credit-rates",
        "/platform/credit-prices",
      ]) {
        await open(page, path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoViolations(page, `${path} ${theme}`);
      }
      await page.getByTestId("price-row-product_description").getByRole("button").click();
      await expect(page.getByTestId("price-save")).toBeVisible();
      await expectNoViolations(page, `the price dialog ${theme}`, true);
    });
  }

  test("on a phone nothing overflows and a pack is bought with the keyboard", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false });
    await credits(request, { owner: SINGLE, balance: 300, history: 12 });
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.client);
    await open(page, "/credits");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.getByTestId("pack-buy-1").focus();
    await expect(page.getByTestId("pack-buy-1")).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/kind=pack/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("the adjust dialog traps the keyboard and gives the focus back", async ({ page }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/organizations/org-1");
    const open_ = page.getByTestId("adjust-open");
    await open_.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await expect(page.getByLabel("Amount", { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(open_).toBeFocused();
  });
});
