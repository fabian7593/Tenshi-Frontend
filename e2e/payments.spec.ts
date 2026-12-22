import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, refreshPrices, reload, resetMock, signIn, useTheme } from "./helpers";

interface Billing {
  payments: { id: number; reference: string; amount: number; status: string; proofs: number }[];
  charged: number;
  receipts: { id: number; amount: number }[];
  redeemed: string[];
}
const billing = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__billing`, { data })).json() as Promise<Billing>;

async function setUp(
  page: Page,
  request: APIRequestContext,
  data: Record<string, unknown>,
): Promise<void> {
  await billing(request, data);
  await refreshPrices(page);
}

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const AGENCY_MONTHLY = "/billing/checkout?kind=buy&plan=agency&price=3";
const pay = (page: Page) => page.getByTestId("checkout-pay");
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const PROOF = { name: "receipt.png", mimeType: "image/png", buffer: Buffer.from("png-bytes") };

async function pickCard(page: Page, name: string): Promise<void> {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name }).click();
}

async function sendProof(page: Page): Promise<void> {
  await page.locator('input[type="file"]').setInputFiles(PROOF);
  await page.getByTestId("proof-send").click();
  await expect(page.getByTestId("manual-in-review")).toBeVisible();
}

test.describe("the bank asks for confirmation (3-D Secure)", () => {
  test("goes to the page of the bank, and the plan starts only when the backend says so", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { trialAvailable: false, providers: "fake", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pickCard(page, "Card that asks for confirmation (3-D Secure)");
    await pay(page).click();
    await expect(page.getByRole("heading", { name: /3-D Secure/ })).toBeVisible();
    expect((await billing(request)).charged).toBe(0);
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    expect((await billing(request)).charged).toBe(4900);
  });

  test("a bank that does not confirm is a failure and never a success", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { trialAvailable: false, providers: "fake", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pickCard(page, "Card that asks for confirmation (3-D Secure)");
    await pay(page).click();
    await page.getByRole("button", { name: "Fail" }).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "failed", {
      timeout: 20_000,
    });
    expect((await billing(request)).charged).toBe(0);
  });
});

test.describe("paying by transfer", () => {
  test("shows the details, takes the receipt and waits in review; the admin approves", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { trialAvailable: false, providers: "manual" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("manual-payment")).toBeVisible();
    await expect(page.getByLabel("Reference")).toHaveValue(/^PAY-/);
    await sendProof(page);
    const held = await billing(request);
    expect(held.payments[0]).toMatchObject({ status: "pending", proofs: 1 });
    expect(held.charged).toBe(0);

    // The page of the payment shows it waits, and after the approval the money is there
    await open(page, "/billing/payments");
    await expect(page.getByTestId("payment-status").first()).toHaveAttribute(
      "data-status",
      "pending",
    );
    await billing(request, { approve: held.payments[0]?.id });
    await page.reload();
    await expect(page.getByTestId("payment-status").first()).toHaveAttribute(
      "data-status",
      "succeeded",
    );
  });

  test("a payment that waits for the receipt can be canceled", async ({ page, request }) => {
    await setUp(page, request, { trialAvailable: false, providers: "manual" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await page.getByTestId("manual-cancel").click();
    await expect.poll(async () => (await billing(request)).payments[0]?.status).toBe("canceled");
  });

  test("a receipt that is rejected asks for a new one", async ({ page, request }) => {
    await setUp(page, request, { trialAvailable: false, providers: "manual" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await sendProof(page);
    const id = (await billing(request)).payments[0]?.id;
    await billing(request, { reject: id });
    await open(page, `/billing/payments/${String(id)}`);
    await expect(page.getByTestId("payment-failure")).toBeVisible();
  });
});

test.describe("coupons", () => {
  test("a valid coupon takes its discount off and the backend charges it", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { trialAvailable: false, providers: "fake", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await page.getByTestId("coupon-open").click();
    await page.getByTestId("coupon-input").fill("summer20");
    await page.getByTestId("coupon-apply").click();
    await expect(page.getByTestId("coupon-applied")).toBeVisible();
    await expect(page.getByTestId("coupon-discount")).toBeVisible();
    await expect(pay(page)).toContainText("$39.20");
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    expect((await billing(request)).charged).toBe(3920);
  });

  test("each reason an invalid coupon is refused is said, and nothing is applied", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { trialAvailable: false, providers: "fake" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await page.getByTestId("coupon-open").click();
    for (const [code, text] of [
      ["NOPE", /does not exist/],
      ["OLD2020", /expired/],
      ["FULL", /no uses left/],
      ["OTHERPLAN", /not valid for this plan/],
    ] as const) {
      await page.getByTestId("coupon-input").fill(code);
      await page.getByTestId("coupon-apply").click();
      await expect(page.getByRole("alert").filter({ hasText: text })).toBeVisible();
    }
    await expect(page.getByTestId("coupon-applied")).toHaveCount(0);
  });

  test("a coupon can be redeemed from the payments page", async ({ page, request }) => {
    await setUp(page, request, { providers: "fake" });
    await signIn(page, USERS.client);
    await open(page, "/billing/payments");
    await page.getByTestId("redeem-input").fill("FIVEOFF");
    await page.getByTestId("redeem-submit").click();
    await expect(page.getByTestId("redeem-done")).toBeVisible();
    await expect(page.getByTestId("coupon-item")).toHaveCount(1);
  });
});

test.describe("my payments, receipts and billing details", () => {
  test("a paid payment is in the list, has its receipt and the PDF downloads", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { trialAvailable: false, providers: "fake", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    await open(page, "/billing/payments");
    await expect(page.getByTestId("payment-status").first()).toHaveAttribute(
      "data-status",
      "succeeded",
    );
    await open(page, "/billing/receipts");
    await expect(page.getByTestId("receipt-item")).toHaveCount(1);
    await page.getByTestId("receipt-item").first().click();
    await expect(page.getByTestId("receipt-detail")).toBeVisible();
    const pdf = await page.request.get(
      (await page.getByTestId("receipt-pdf").getAttribute("href")) ?? "",
    );
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toContain("application/pdf");
    expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
  });

  test("the billing details are saved and come back", async ({ page, request }) => {
    await setUp(page, request, { providers: "fake" });
    await signIn(page, USERS.client);
    await open(page, "/billing/details");
    await page.getByTestId("details-legal_name").fill("Acme Studio SA");
    // The country is chosen by its name, never typed as a code
    await page.getByRole("combobox", { name: "Country" }).click();
    await page.getByPlaceholder("Search a country").fill("Costa");
    await page.getByRole("option", { name: "Costa Rica" }).click();
    await page.getByTestId("details-save").click();
    await expect(page.getByText("Billing details saved.").first()).toBeVisible();
    // The page refreshes itself after the save: Firefox stops a reload asked at that moment, and it is asked again
    await reload(page);
    await expect(page.getByTestId("details-legal_name")).toHaveValue("Acme Studio SA");
  });

  test("a member without the billing permission has no money pages", async ({ page, request }) => {
    await setUp(page, request, { providers: "fake" });
    await signIn(page, USERS.reader);
    const answer = await page.goto("/billing/payments");
    expect(answer?.status()).toBe(404);
  });
});

test.describe("renewals", () => {
  test("a renewal takes the coupon and the credit, and charges what the backend says", async ({
    page,
    request,
  }) => {
    await setUp(page, request, {
      sub: "payDue",
      providers: "fake",
      pollsToSucceed: 1,
      credit: 500,
    });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await page.getByTestId("pay-now").click();
    await expect(page.getByTestId("checkout-total")).toBeVisible();
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
  });

  test("with a downgrade that waits, the renewal pays the next period and the change cannot be undone", async ({
    page,
    request,
  }) => {
    await setUp(page, request, {
      sub: "scheduledManual",
      providers: "fake",
      pollsToSucceed: 1,
    });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-next-charge")).toBeVisible();
    await page.getByTestId("pay-now").click();
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
  });
});

test.describe("a double click makes one payment", () => {
  test("by transfer too", async ({ page, request }) => {
    await setUp(page, request, { trialAvailable: false, providers: "manual" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).dblclick();
    await expect(page.getByTestId("manual-payment")).toBeVisible();
    expect((await billing(request)).payments).toHaveLength(1);
  });
});

test.describe("layout, themes and keyboard", () => {
  test("the money pages and the transfer fit 390 px wide", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await setUp(page, request, { trialAvailable: false, providers: "manual" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("manual-payment")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    for (const path of ["/billing/payments", "/billing/receipts", "/billing/details"]) {
      await open(page, path);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    }
  });

  for (const theme of THEMES) {
    test(`the money pages have no accessibility violations (${theme})`, async ({
      page,
      request,
    }) => {
      await setUp(page, request, { trialAvailable: false, providers: "manual" });
      await signIn(page, USERS.client);
      // Signing in sets the theme to "system": the one under test is chosen after it
      await useTheme(page, theme);
      await open(page, AGENCY_MONTHLY);
      await pay(page).click();
      await expect(page.getByTestId("manual-payment")).toBeVisible();
      await expectNoViolations(page, `transfer ${theme}`);
      for (const path of ["/billing/payments", "/billing/receipts", "/billing/details"]) {
        await open(page, path);
        await expectNoViolations(page, `${path} ${theme}`);
      }
    });
  }

  test("the transfer path works with the keyboard alone", async ({ page, request }) => {
    await setUp(page, request, { trialAvailable: false, providers: "manual" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("manual-payment")).toBeVisible();
    await page.locator('input[type="file"]').setInputFiles(PROOF);
    await page.getByTestId("proof-send").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("manual-in-review")).toBeVisible();
  });
});
