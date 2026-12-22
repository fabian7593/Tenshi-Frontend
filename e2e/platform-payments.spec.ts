import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, refreshPrices, resetMock, signIn, useTheme } from "./helpers";

interface Billing {
  payments: {
    id: number;
    reference: string;
    amount: number;
    status: string;
    refunded: number;
    failure: string | null;
  }[];
  charged: number;
  redeemed: string[];
  coupons: { id: number; code: string; redeemed: number; archived: boolean }[];
}
const billing = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__billing`, { data })).json() as Promise<Billing>;

const PLATFORM_USER = USERS.superAdmin;
const READER = "paula.payments@example.com";
const MULTI = "sue.super@example.com";
const AGENCY_MONTHLY = "/billing/checkout?kind=buy&plan=agency&price=3";
const PROOF = { name: "receipt.png", mimeType: "image/png", buffer: Buffer.from("png-bytes") };
const PAID = {
  owner: USERS.client,
  amount: 5000,
  status: "succeeded",
  provider: "fake",
  flow: "direct",
  events: true,
};

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const asPlatform = async (page: Page, email: string = PLATFORM_USER) => {
  await page.context().clearCookies();
  await signIn(page, email);
};
const toast = (page: Page, text: string | RegExp) =>
  typeof text === "string"
    ? page.getByText(text, { exact: true }).first()
    : page.getByText(text).first();
const confirmBox = (page: Page) => page.locator('[role="alertdialog"], [role="dialog"]');

/** The customer pays by transfer and uploads the receipt; the page ends signed in as the platform. */
async function transferWaiting(page: Page, request: APIRequestContext): Promise<number> {
  await billing(request, { trialAvailable: false, providers: "manual" });
  await refreshPrices(page);
  await signIn(page, USERS.client);
  await open(page, AGENCY_MONTHLY);
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("manual-payment")).toBeVisible();
  await page.locator('input[type="file"]').setInputFiles(PROOF);
  await page.getByTestId("proof-send").click();
  await expect(page.getByTestId("manual-in-review")).toBeVisible();
  const id = (await billing(request)).payments[0]?.id ?? 0;
  await asPlatform(page);
  return id;
}

async function refund(page: Page, mode: "full" | "partial", amount = ""): Promise<void> {
  await page.getByTestId("refund-open").click();
  const dialog = page.getByRole("dialog");
  if (mode === "partial") {
    await dialog.getByRole("radio", { name: /Part of it/ }).click();
    await dialog.getByLabel(/^Amount to give back/).fill(amount);
  }
  await dialog.getByTestId("refund-typed").fill(amount === "" ? "50" : amount);
  await dialog.getByTestId("refund-confirm").click();
}

const refundedOf = (page: Page) => page.getByTestId("admin-refunded");

test.describe("the payments of the platform", () => {
  test("lists them, searches by reference, filters by status and opens one", async ({
    page,
    request,
  }) => {
    await billing(request, {
      providers: "full",
      seedPayments: [
        { ...PAID },
        { ...PAID, amount: 2900, status: "failed", failure: "card_declined" },
        { ...PAID, amount: 1200, status: "pending", provider: "manual", flow: "manual", proofs: 1 },
      ],
    });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments");
    await expect(page.getByRole("heading", { name: "Payments", level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: /^PAY-MK/ })).toHaveCount(3);

    await page.getByRole("searchbox", { name: "Search by reference" }).fill("MK000002");
    await expect(page).toHaveURL(/q=MK000002/);
    await expect(page.getByRole("link", { name: /^PAY-MK/ })).toHaveCount(1);
    await expect(page.getByTestId("payment-status").first()).toHaveAttribute(
      "data-status",
      "failed",
    );

    await open(page, "/platform/payments?status=pending");
    await expect(page.getByRole("link", { name: /^PAY-MK/ })).toHaveCount(1);
    await page.getByRole("link", { name: "PAY-MK000003" }).click();
    await expect(page.getByTestId("admin-payment-detail")).toBeVisible();
    await expect(page.getByTestId("admin-proofs")).toContainText("receipt-1.png");
  });

  test("the date and account filters write the address and narrow the list", async ({
    page,
    request,
  }) => {
    await billing(request, {
      providers: "fake",
      seedPayments: [
        { ...PAID, createdAt: "2026-03-01T10:00:00Z" },
        { ...PAID, owner: "other@example.com", createdAt: "2026-04-10T10:00:00Z" },
      ],
    });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments?created_date_from=2026-04-01&created_date_to=2026-04-30");
    await expect(page.getByRole("link", { name: /^PAY-MK/ })).toHaveCount(1);
    await open(page, `/platform/payments?user_id=${encodeURIComponent(USERS.client)}`);
    await expect(page.getByRole("link", { name: /^PAY-MK/ })).toHaveCount(1);
    await expect(page.getByTestId("payments-filters")).toBeVisible();
  });

  test("approves a transfer and the customer's plan starts", async ({ page, request }) => {
    const id = await transferWaiting(page, request);
    await open(page, `/platform/payments/${String(id)}`);
    await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "pending");
    await expect(page.getByTestId("admin-proofs")).toContainText("receipt.png");
    await expect(page.getByTestId("proof-open")).toBeVisible();

    await page.getByTestId("approve-open").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Approve this payment?")).toBeVisible();
    await dialog.getByTestId("approve-confirm").click();
    await expect(toast(page, "Payment approved.")).toBeVisible();
    await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "succeeded");
    await expect(page.getByTestId("approve-open")).toHaveCount(0);
    expect((await billing(request)).charged).toBe(4900);
    await expect(page.getByTestId("admin-receipt")).toBeVisible();

    await page.context().clearCookies();
    await signIn(page, USERS.client);
    await open(page, `/billing/payments/${String(id)}`);
    await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "succeeded");
    await open(page, "/billing");
    await expect(page.getByText("Agency").first()).toBeVisible();
  });

  test("rejects a transfer with a reason the customer reads, and offers to pay again", async ({
    page,
    request,
  }) => {
    const id = await transferWaiting(page, request);
    await open(page, `/platform/payments/${String(id)}`);
    await page.getByTestId("reject-open").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("reject-confirm")).toBeDisabled();
    await dialog.getByLabel(/^Reason for the customer/).fill("The amount does not match");
    await dialog.getByTestId("reject-confirm").click();
    await expect(toast(page, "Payment rejected.")).toBeVisible();
    await expect(page.getByTestId("payment-status").first()).toHaveAttribute(
      "data-status",
      "failed",
    );
    await expect(page.getByTestId("admin-failure")).toContainText("The amount does not match");
    expect((await billing(request)).charged).toBe(0);

    await page.context().clearCookies();
    await signIn(page, USERS.client);
    await open(page, `/billing/payments/${String(id)}`);
    await expect(page.getByTestId("payment-failure")).toContainText("The amount does not match");
    await page.getByTestId("payment-pay-again").click();
    await expect(page).toHaveURL(/\/billing\/plans/);
  });

  test("a decision is refused when somebody decided first, with a message of ours", async ({
    page,
    request,
  }) => {
    const id = await transferWaiting(page, request);
    await open(page, `/platform/payments/${String(id)}`);
    await billing(request, { approve: id });
    await page.getByTestId("approve-open").click();
    await page.getByRole("dialog").getByTestId("approve-confirm").click();
    await expect(page.getByRole("dialog")).toContainText("Someone already approved or rejected");
    await expect(page.getByRole("dialog")).not.toContainText("INTERNAL-ONLY");
  });

  test("gives back part of a payment and then the rest", async ({ page, request }) => {
    await billing(request, { providers: "fake", seedPayments: [PAID] });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments/1");
    await expect(refundedOf(page)).toContainText("$0");

    // The button needs the amount typed back before money moves
    await page.getByTestId("refund-open").click();
    await expect(page.getByTestId("refund-confirm")).toBeDisabled();
    await page.getByRole("dialog").getByTestId("refund-typed").fill("49");
    await expect(page.getByTestId("refund-confirm")).toBeDisabled();
    await page.keyboard.press("Escape");

    await refund(page, "partial", "10");
    await expect(toast(page, "Refund made.")).toBeVisible();
    await expect(refundedOf(page)).toContainText("$10");
    await expect(refundedOf(page)).toContainText("$40 left");
    await expect(page.getByTestId("payment-status")).toHaveAttribute(
      "data-status",
      "partially_refunded",
    );
    await expect(page.getByTestId("refund-item")).toHaveCount(1);

    await page.getByTestId("refund-open").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: /Part of it/ }).click();
    await dialog.getByLabel(/^Amount to give back/).fill("40.01");
    await expect(dialog.getByText(/at most \$40/)).toBeVisible();
    await dialog.getByRole("radio", { name: /All that is left/ }).click();
    await dialog.getByTestId("refund-typed").fill("40");
    await dialog.getByTestId("refund-confirm").click();
    await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "refunded");
    await expect(page.getByTestId("refund-open")).toHaveCount(0);
    await expect(page.getByTestId("refund-item")).toHaveCount(2);
    expect((await billing(request)).payments[0]?.refunded).toBe(5000);

    // The customer reads that the money was given back
    await page.context().clearCookies();
    await signIn(page, USERS.client);
    await open(page, "/billing/payments/1");
    await expect(page.getByTestId("payment-refund-note")).toContainText("$50");
  });

  test("a refund the provider did not answer stays open until it is closed", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "fake", seedPayments: [PAID], refundOutcome: "pending" });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments/1");
    await refund(page, "partial", "10");
    await expect(toast(page, /has not answered yet/)).toBeVisible();
    await expect(page.getByTestId("refund-item")).toHaveAttribute("data-status", "pending");
    await expect(page.getByTestId("refund-open-help")).toBeVisible();
    // What is asked of the provider counts as spent: only $40 can be asked for now
    await page.getByTestId("refund-open").click();
    await expect(page.getByRole("dialog")).toContainText("$40");
    await page.keyboard.press("Escape");

    await page.getByTestId("refund-resolve").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Close the open refund")).toBeVisible();
    await dialog.getByTestId("resolve-confirm").click();
    await expect(toast(page, "Refund closed.")).toBeVisible();
    await expect(page.getByTestId("refund-item")).toHaveAttribute("data-status", "succeeded");
    await expect(refundedOf(page)).toContainText("$10");
    await expect(page.getByTestId("refund-resolve")).toHaveCount(0);
  });

  test("a refund that did not happen frees its amount again", async ({ page, request }) => {
    await billing(request, { providers: "fake", seedPayments: [PAID], refundOutcome: "unknown" });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments/1");
    await refund(page, "partial", "10");
    await expect(page.getByTestId("refund-item")).toHaveAttribute("data-status", "unknown");
    await page.getByTestId("refund-resolve").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("radio", { name: /was not given back/ }).click();
    await dialog.getByTestId("resolve-confirm").click();
    await expect(page.getByTestId("refund-item")).toHaveAttribute("data-status", "failed");
    await expect(refundedOf(page)).toContainText("$0");
    await expect(page.getByTestId("refund-open")).toBeVisible();
  });

  test("a provider that cannot be reached says so and changes nothing", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "fake", seedPayments: [PAID], providerDown: true });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments/1");
    await refund(page, "full");
    await expect(page.getByRole("dialog")).toContainText("payment provider did not answer");
    await page.keyboard.press("Escape");
    await expect(refundedOf(page)).toContainText("$0");
    await expect(page.getByTestId("refund-item")).toHaveCount(0);
  });

  test("a refund of a transfer is only recorded, and says the money goes back by hand", async ({
    page,
    request,
  }) => {
    const id = await transferWaiting(page, request);
    await billing(request, { approve: id });
    await open(page, `/platform/payments/${String(id)}`);
    await page.getByTestId("refund-open").click();
    await expect(page.getByRole("dialog")).toContainText("Send the money back by hand");
  });

  test("without transfers in the app the payment can be read but not decided", async ({
    page,
    request,
  }) => {
    await billing(request, {
      providers: "fake",
      seedPayments: [{ ...PAID, status: "pending", provider: "manual", flow: "manual" }],
    });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments/1");
    await expect(page.getByTestId("admin-payment-detail")).toBeVisible();
    await expect(page.getByTestId("approve-open")).toHaveCount(0);
    await expect(page.getByTestId("reject-open")).toHaveCount(0);
    await expect(page.getByText(/Transfers are off in this app/)).toBeVisible();
  });
});

test.describe("who can see them, and when they exist", () => {
  test("a person without the permission is told there is no access, and a company owner too", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "fake" });
    await refreshPrices(page);
    await signIn(page, USERS.owner);
    for (const path of ["/platform/payments", "/platform/coupons"]) {
      await open(page, path);
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
    }
    await asPlatform(page, USERS.admin);
    await open(page, "/platform/payments");
    await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
  });

  test("who only reads sees the payment and the coupons but no way to change them", async ({
    page,
    request,
  }) => {
    await billing(request, {
      providers: "full",
      seedPayments: [PAID, { ...PAID, status: "pending", provider: "manual", flow: "manual" }],
    });
    await refreshPrices(page);
    await signIn(page, READER);
    await open(page, "/platform/payments/1");
    await expect(page.getByTestId("admin-payment-detail")).toBeVisible();
    await expect(page.getByTestId("refund-open")).toHaveCount(0);
    await open(page, "/platform/payments/2");
    await expect(page.getByTestId("approve-open")).toHaveCount(0);
    await expect(page.getByTestId("reject-open")).toHaveCount(0);
    await open(page, "/platform/coupons");
    await expect(page.getByRole("link", { name: "SUMMER20" })).toBeVisible();
    await expect(page.getByTestId("coupon-new")).toHaveCount(0);
    await page.getByRole("button", { name: "Actions for SUMMER20" }).click();
    await expect(page.getByRole("menuitem", { name: "Open" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Archive" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
  });

  test("it is a page that does not exist where billing or the ways to pay are off", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "off" });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    expect((await page.goto("/platform/payments"))?.status()).toBe(404);
    expect((await page.goto("/platform/payments/1"))?.status()).toBe(404);
    await billing(request, { providers: "fake", on: false });
    await refreshPrices(page);
    expect((await page.goto("/platform/payments"))?.status()).toBe(404);
    expect((await page.goto("/platform/coupons"))?.status()).toBe(404);
  });

  test("a payment that does not exist is a page that does not exist", async ({ page, request }) => {
    await billing(request, { providers: "fake" });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    expect((await page.goto("/platform/payments/999"))?.status()).toBe(404);
    expect((await page.goto("/platform/payments/abc"))?.status()).toBe(404);
  });

  test("with companies the list names the company and who paid, and without them the person", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "fake", seedPayments: [{ ...PAID, owner: "org-1" }] });
    await refreshPrices(page);
    await signIn(page, MULTI);
    await open(page, "/platform/payments");
    await expect(page.getByRole("columnheader", { name: "Company" })).toBeVisible();
    const row = page.getByRole("row").filter({ hasText: "olga@example.com" });
    await expect(row.getByRole("link", { name: "Acme Inc." })).toHaveAttribute(
      "href",
      "/platform/organizations/org-1",
    );
    await asPlatform(page);
    await open(page, "/platform/payments");
    await expect(page.getByRole("columnheader", { name: "User" })).toBeVisible();
  });
});

test.describe("the coupons of the platform", () => {
  test("makes a coupon, a customer uses it and from then on it is archived, never deleted", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, providers: "fake", pollsToSucceed: 1 });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/coupons");
    await expect(page.getByRole("heading", { name: "Coupons", level: 1 })).toBeVisible();
    await page.getByTestId("coupon-new").click();
    await page.getByLabel(/^Code/).fill("autumn15");
    await page.getByLabel(/^Name/).fill("Autumn 15");
    await page.getByLabel(/^Percent off/).fill("15");
    await page.getByTestId("coupon-save").click();
    await expect(toast(page, "Coupon created.")).toBeVisible();
    await expect(page).toHaveURL(/\/platform\/coupons$/);
    await expect(page.getByRole("link", { name: "AUTUMN15" })).toBeVisible();

    // The same code twice is refused
    await open(page, "/platform/coupons/new");
    await page.getByLabel(/^Code/).fill("autumn15");
    await page.getByLabel(/^Name/).fill("Again");
    await page.getByLabel(/^Percent off/).fill("10");
    await page.getByTestId("coupon-save").click();
    await expect(page.getByRole("alert").first()).toContainText(/already exists|Check/);
    await expect(page).toHaveURL(/\/platform\/coupons\/new/);

    // Unused: it can be deleted; the customer uses it first
    await page.context().clearCookies();
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await page.getByTestId("coupon-open").click();
    await page.getByTestId("coupon-input").fill("autumn15");
    await page.getByTestId("coupon-apply").click();
    await expect(page.getByTestId("checkout-pay")).toContainText("$41.65");
    await page.getByTestId("checkout-pay").click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    expect((await billing(request)).charged).toBe(4165);

    await asPlatform(page);
    await open(page, "/platform/coupons");
    await page.getByRole("link", { name: "AUTUMN15" }).click();
    await expect(page.getByTestId("coupon-usage")).toHaveText("1");
    await expect(page.getByTestId("coupon-used-note")).toBeVisible();
    await expect(page.getByTestId("coupon-delete")).toHaveCount(0);
    await expect(page.getByLabel(/^Code/)).toBeDisabled();
    await expect(page.getByLabel(/^Percent off/)).toBeDisabled();

    await page.getByTestId("coupon-archive").click();
    await confirmBox(page).getByRole("button", { name: "Archive", exact: true }).click();
    await expect(toast(page, "Coupon AUTUMN15 archived.")).toBeVisible();
    await open(page, "/platform/coupons?status=archived");
    await expect(page.getByRole("link", { name: "AUTUMN15" })).toBeVisible();
    await page.getByRole("link", { name: "AUTUMN15" }).click();
    await expect(page.getByTestId("coupon-archive")).toHaveCount(0);
    await expect(page.getByLabel(/^Name/)).toBeDisabled();
  });

  test("a coupon nobody used is deleted for good", async ({ page, request }) => {
    await billing(request, { providers: "fake" });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/coupons");
    await page.getByRole("button", { name: "Actions for FIVEOFF" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await confirmBox(page).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(toast(page, "Coupon FIVEOFF deleted.")).toBeVisible();
    await expect(page.getByRole("link", { name: "FIVEOFF" })).toHaveCount(0);
    // The ones that were used cannot be deleted from the menu
    await page.getByRole("button", { name: "Actions for FULL" }).click();
    await expect(page.getByRole("menuitem", { name: "Delete" })).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: "Archive" })).toBeVisible();
  });

  test("checks the form before sending and never lets what was fixed be changed", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "fake" });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/coupons/new");
    await page.getByTestId("coupon-save").click();
    await expect(page.getByText("Code is required.")).toBeVisible();
    await page.getByLabel(/^Code/).fill("x y");
    await page.getByLabel(/^Name/).fill("Bad code");
    await page.getByLabel(/^Percent off/).fill("150");
    await page.getByTestId("coupon-save").click();
    await expect(page).toHaveURL(/\/platform\/coupons\/new/);
    expect((await billing(request)).coupons.some((coupon) => coupon.code === "X Y")).toBe(false);

    await open(page, "/platform/coupons/2");
    await expect(page.getByLabel(/^Code/)).toBeDisabled();
    await expect(page.getByLabel(/^Amount off/)).toBeDisabled();
    // The amount is in the one currency of the project: said in words, never chosen
    await expect(page.getByText("In US dollars, the currency of the whole project.")).toBeVisible();
    await expect(page.getByRole("combobox", { name: "Currency", exact: true })).toHaveCount(0);
    await page.getByLabel(/^Name/).fill("Five off, renamed");
    await page.getByTestId("coupon-save").click();
    await expect(toast(page, "Changes saved.")).toBeVisible();
    await expect(page.getByRole("link", { name: "FIVEOFF" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Five off, renamed" })).toBeVisible();
  });

  test("a coupon that does not exist is a page that does not exist", async ({ page, request }) => {
    await billing(request, { providers: "fake" });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    expect((await page.goto("/platform/coupons/999"))?.status()).toBe(404);
  });
});

test.describe("on a phone and with the keyboard", () => {
  test("the list, the detail and the editor fit in 390 pixels", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await billing(request, { providers: "full", seedPayments: [PAID] });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    for (const path of [
      "/platform/payments",
      "/platform/payments/1",
      "/platform/coupons",
      "/platform/coupons/new",
      "/platform/coupons/1",
    ]) {
      await open(page, path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await overflow(page), path).toBeLessThanOrEqual(0);
    }
    await open(page, "/platform/payments/1");
    await page.getByTestId("refund-open").click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("the refund is made from the keyboard and the focus comes back", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "fake", seedPayments: [PAID] });
    await refreshPrices(page);
    await signIn(page, PLATFORM_USER);
    await open(page, "/platform/payments/1");
    const opener = page.getByTestId("refund-open");
    await opener.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(opener).toBeFocused();
    await page.keyboard.press("Enter");
    await page.getByTestId("refund-typed").fill("50");
    await page.keyboard.press("Tab");
    await expect(page.getByTestId("refund-confirm")).toBeEnabled();
  });
});

for (const theme of THEMES) {
  test.describe(`accessibility in the ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
    });

    test("the lists, the detail, the dialogs and the coupon editor have no violations", async ({
      page,
      request,
    }) => {
      await billing(request, {
        providers: "full",
        seedPayments: [
          PAID,
          { ...PAID, status: "pending", provider: "manual", flow: "manual", proofs: 1 },
        ],
        refundOutcome: "pending",
      });
      await refreshPrices(page);
      await signIn(page, PLATFORM_USER);
      await open(page, "/platform/payments");
      await expectNoViolations(page, "payments list");
      await open(page, "/platform/payments/2");
      await expectNoViolations(page, "payment waiting");
      await page.getByTestId("approve-open").click();
      await expectNoViolations(page, "approve dialog", true);
      await page.keyboard.press("Escape");
      await page.getByTestId("reject-open").click();
      await expectNoViolations(page, "reject dialog", true);
      await page.keyboard.press("Escape");

      await open(page, "/platform/payments/1");
      await refund(page, "partial", "10");
      await expect(page.getByTestId("refund-item")).toHaveCount(1);
      await expectNoViolations(page, "payment with an open refund");
      await page.getByTestId("refund-open").click();
      await expectNoViolations(page, "refund dialog", true);
      await page.keyboard.press("Escape");
      await page.getByTestId("refund-resolve").click();
      await expectNoViolations(page, "resolve dialog", true);
      await page.keyboard.press("Escape");

      await open(page, "/platform/coupons");
      await expectNoViolations(page, "coupons list");
      await page.getByRole("button", { name: "Actions for FIVEOFF" }).click();
      await page.getByRole("menuitem", { name: "Archive" }).click();
      await expectNoViolations(page, "archive dialog", true);
      await page.keyboard.press("Escape");
      await open(page, "/platform/coupons/new");
      await expectNoViolations(page, "new coupon");
      await open(page, "/platform/coupons/1");
      await expectNoViolations(page, "coupon");
    });
  });
}
