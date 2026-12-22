import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, refreshPrices, resetMock, signIn, useTheme } from "./helpers";

const SINGLE = "user:ana.client@example.com";
const COMPANY = "organization:org-1";

const billing = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__billing`, { data });
const credits = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__credits`, { data });

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const banner = (page: Page, kind: string) => page.getByTestId(`notice-${kind}`);
const dismissButton = (page: Page) => page.getByRole("button", { name: "Dismiss this notice" });
const anyBanner = (page: Page) =>
  page.locator('[data-testid^="notice-"]:not([data-testid="notice-action"])');
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("the banner of the app", () => {
  test("a failed payment shows the end of the grace days, offers to pay and cannot be dismissed", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "pastDueManual" });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "pastDue")).toContainText("Your last payment failed");
    await expect(banner(page, "pastDue")).toContainText("Pay before");
    await expect(dismissButton(page)).toHaveCount(0);
    await page.getByTestId("notice-action").click();
    await expect(page).toHaveURL(/\/billing\/checkout/);
    // The billing pages say it in full: the banner is not repeated there, and it is back everywhere else
    await expect(banner(page, "pastDue")).toHaveCount(0);
    await open(page, "/documents");
    await expect(banner(page, "pastDue")).toBeVisible();
  });

  test("a charge that failed and is tried again by itself offers no payment, only the plan", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "pastDueAuto" });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "pastDue")).toContainText("We try the charge again by ourselves");
    await page.getByTestId("notice-action").click();
    await expect(page).toHaveURL(/\/billing$/);
    await expect(page.getByTestId("pay-now")).toHaveCount(0);
  });

  test("a renewal that has to be paid by hand asks for the payment", async ({ page, request }) => {
    await billing(request, { sub: "payDue" });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "payDue")).toContainText("needs a payment");
    await expect(page.getByTestId("notice-action")).toContainText("Pay now");
  });

  test("a subscription that ends in a few days and a trial that ends soon each have their notice", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "endingSoon" });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "ending")).toContainText("ends soon");
    await billing(request, { sub: "trialSoon" });
    await open(page, "/documents");
    await expect(banner(page, "trialEnding")).toContainText("free trial ends soon");
  });

  test("a subscription that ends far away has no notice", async ({ page, request }) => {
    await billing(request, { sub: "activeAuto" });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(anyBanner(page)).toHaveCount(0);
  });

  test("low credits ask for a pack, and the notice is not repeated on the wallet page", async ({
    page,
    request,
  }) => {
    await credits(request, { owner: SINGLE, lastPack: 1000, balance: 1050 });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "lowCredits")).toHaveCount(0);

    await credits(request, { owner: SINGLE, balance: 50 });
    await open(page, "/documents");
    await expect(banner(page, "lowCredits")).toContainText("50 of 1,000 are left");
    await page.getByTestId("notice-action").click();
    await expect(page).toHaveURL(/\/credits/);
    await expect(banner(page, "lowCredits")).toHaveCount(0);

    // Nothing left is said as such
    await credits(request, { owner: SINGLE, balance: 0 });
    await open(page, "/documents");
    await expect(banner(page, "noCredits")).toContainText("no credits left");
  });

  test("a transfer that was approved is news", async ({ page, request }) => {
    await billing(request, {
      seedPayments: [
        { owner: "ana.client@example.com", flow: "manual", status: "succeeded", amount: 4900 },
      ],
    });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "paymentApproved")).toContainText("approved");
  });

  test("a transfer that was rejected is news too", async ({ page, request }) => {
    await billing(request, {
      seedPayments: [
        {
          owner: "ana.client@example.com",
          flow: "manual",
          status: "failed",
          failure: "rejected: The receipt is not readable",
          amount: 4900,
        },
      ],
    });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "paymentRejected")).toContainText("rejected");
  });

  test("one banner at a time by priority, and a dismissed one stays away for the session", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "endingSoon" });
    await credits(request, { owner: SINGLE, lastPack: 1000, balance: 20 });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    // The subscription that ends comes before the low credits
    await expect(anyBanner(page)).toHaveCount(1);
    await expect(banner(page, "ending")).toBeVisible();
    await dismissButton(page).click();
    await expect(banner(page, "ending")).toHaveCount(0);
    // The next one shows
    await expect(banner(page, "lowCredits")).toBeVisible();
    await expect(anyBanner(page)).toHaveCount(1);
    // Moving around the app does not bring the first one back
    await open(page, "/account");
    await expect(banner(page, "ending")).toHaveCount(0);
  });

  test("without the credits module there is no credit notice, without billing no subscription notice", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "endingSoon" });
    await credits(request, { owner: SINGLE, lastPack: 1000, balance: 20, on: false });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "lowCredits")).toHaveCount(0);
    await expect(banner(page, "ending")).toBeVisible();

    await billing(request, { on: false });
    await open(page, "/documents");
    await expect(anyBanner(page)).toHaveCount(0);
  });

  test("a company notice reaches the owner and the member of the company", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "pastDueManual", owner: "org-1" });
    await credits(request, { owner: COMPANY, lastPack: 1000, balance: 10 });
    await signIn(page, USERS.owner);
    await open(page, "/documents");
    await expect(banner(page, "pastDue")).toBeVisible();
    await expect(page.getByTestId("notice-action")).toBeVisible();
    await page.context().clearCookies();
    await signIn(page, "mia.member@example.com");
    await open(page, "/documents");
    await expect(banner(page, "pastDue")).toBeVisible();
    // A member cannot pay: the banner tells whom to ask instead of offering a button
    await expect(page.getByTestId("notice-action")).toHaveCount(0);
    await expect(banner(page, "pastDue")).toContainText("Ask the owner");
  });
});

test.describe("the usage bars", () => {
  test("they warn at 80 %, turn to danger at 100 % and offer to change the plan", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto", usage: "warn" });
    await signIn(page, USERS.client);
    await open(page, "/billing/usage");
    await expect(
      page.locator('[data-testid="usage-metric"][data-level="warning"]').first(),
    ).toBeVisible();
    await billing(request, { usage: "full" });
    await open(page, "/billing/usage");
    const full = page.locator('[data-testid="usage-metric"][data-level="danger"]').first();
    await expect(full).toBeVisible();
    await expect(page.getByRole("link", { name: "Change plan" }).first()).toBeVisible();
  });
});

test.describe("the sheet of a refused call", () => {
  /** The adjust of a wallet is a Server Action of the platform: a path that the mock refuses makes it answer 402 or 429. */
  const profile = (extra: Record<string, unknown>) => ({
    path: "/me/profile",
    method: "PUT",
    ...extra,
  });

  /** Saving the profile is a Server Action: the mock refuses that save (and only it) with a 402 or a quota 429. */
  async function saveRefused(page: Page, request: APIRequestContext, refuse: unknown) {
    await credits(request, { refuse });
    await signIn(page, USERS.client);
    await open(page, "/account");
    await page.getByLabel("First name", { exact: true }).fill("Anita");
    await page.getByRole("button", { name: "Save changes" }).click();
  }

  test("a 402 of the plan opens one sheet with Change plan", async ({ page, request }) => {
    await saveRefused(
      page,
      request,
      profile({ status: 402, data: { reason: "plan_limit", metric: "organization.members" } }),
    );
    const sheet = page.getByTestId("need-sheet-upgrade");
    await expect(page.getByRole("dialog")).toContainText("Your plan does not include this");
    await expect(page.getByTestId("need-action")).toContainText("Change plan");
    await expect(page.getByTestId("need-sheet-credits")).toHaveCount(0);
    await page.getByTestId("need-close").click();
    await expect(sheet).toHaveCount(0);
  });

  test("a 402 for credits opens the sheet with Buy credits", async ({ page, request }) => {
    await saveRefused(
      page,
      request,
      profile({ status: 402, data: { reason: "insufficient_credits" } }),
    );
    await expect(page.getByTestId("need-sheet-credits")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText("no credits left");
    await expect(page.getByTestId("need-action")).toContainText("Buy credits");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("need-sheet-credits")).toHaveCount(0);
  });

  test("a 402 of an action says what it costs, what the person has, and where to buy", async ({
    page,
    request,
  }) => {
    await credits(request, { owner: SINGLE, balance: 3 });
    await saveRefused(
      page,
      request,
      profile({
        status: 402,
        data: {
          reason: "insufficient_credits",
          action: "product_description",
          credits: 5,
          available: 3,
        },
      }),
    );
    await expect(page.getByTestId("need-sheet-credits")).toBeVisible();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("You need more credits");
    await expect(sheet).toContainText("This action costs 5 credits and you have 3.");
    await page.getByTestId("need-action").click();
    await expect(page).toHaveURL(/\/credits$/);
    await expect(page.getByTestId("wallet-available")).toHaveText("3");
  });

  test("a 429 quota only says when the count starts again", async ({ page, request }) => {
    await saveRefused(
      page,
      request,
      profile({
        status: 429,
        data: { reason: "quota_exceeded", metric: "ai.requests" },
        retryAfter: 7200,
      }),
    );
    await expect(page.getByTestId("need-sheet-wait")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText("starts again on");
    await expect(page.getByTestId("need-action")).toHaveCount(0);
    await expect(page.getByTestId("need-close")).toBeVisible();
  });
});

test.describe("the sheet for who cannot buy", () => {
  test("a platform admin without billing rights is told whom to ask and gets no button", async ({
    page,
    request,
  }) => {
    await credits(request, {
      refuse: { path: "/credits/wallets", status: 402, data: { reason: "plan_limit" } },
    });
    await signIn(page, "sue.super@example.com");
    await open(page, "/platform/organizations/org-1");
    await page.getByTestId("adjust-open").click();
    await page.getByLabel("Amount", { exact: true }).fill("10");
    await page.getByLabel("Reason", { exact: true }).fill("Test");
    await page.getByTestId("adjust-confirm").click();
    await expect(page.getByTestId("need-sheet-upgrade")).toBeVisible();
    await expect(page.getByRole("dialog")).toContainText("Ask the owner or an admin");
    await expect(page.getByTestId("need-action")).toHaveCount(0);
  });
});

test.describe("looks", () => {
  for (const theme of THEMES) {
    test(`the banner and the sheet pass axe in ${theme}`, async ({ page, request }) => {
      await billing(request, { sub: "endingSoon" });
      await useTheme(page, theme);
      await signIn(page, USERS.client);
      await open(page, "/documents");
      await expect(banner(page, "ending")).toBeVisible();
      await expectNoViolations(page, `banner ${theme}`);

      await credits(request, {
        refuse: { path: "/credits/wallets", status: 402, data: { reason: "plan_limit" } },
      });
      await page.context().clearCookies();
      await useTheme(page, theme);
      await signIn(page, "sue.super@example.com");
      await open(page, "/platform/organizations/org-1");
      await page.getByTestId("adjust-open").click();
      await page.getByLabel("Amount", { exact: true }).fill("10");
      await page.getByLabel("Reason", { exact: true }).fill("Test");
      await page.getByTestId("adjust-confirm").click();
      await expect(page.getByTestId("need-sheet-upgrade")).toBeVisible();
      await expectNoViolations(page, `sheet ${theme}`, true);
    });
  }

  test("on a phone the banner fits and can be reached with the keyboard", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "endingSoon" });
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.client);
    await open(page, "/documents");
    await expect(banner(page, "ending")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await dismissButton(page).focus();
    await page.keyboard.press("Enter");
    await expect(banner(page, "ending")).toHaveCount(0);
  });
});
