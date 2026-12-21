import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  open,
  refreshPrices,
  resetMock,
  signIn,
  speak,
  useTheme,
  visible,
} from "./helpers";

/**
 * The screen says what is going to be charged before it is charged (specs/110-saas-shapes-and-roles.md, section 21):
 * the quote of a first purchase, the balance, the next charge, a try that was refused and a cancel that came too late.
 */

interface Billing {
  payments: { id: number; reference: string; amount: number; status: string }[];
  charged: number;
}
const billing = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__billing`, { data })).json() as Promise<Billing>;

const AGENCY_MONTHLY = "/billing/checkout?kind=buy&plan=agency&price=3";
const order = (page: Page) => page.getByTestId("checkout-order");
const pay = (page: Page) => page.getByTestId("checkout-pay");
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

async function redeem(page: Page, code: string): Promise<void> {
  await open(page, "/billing/payments");
  await page.getByTestId("redeem-input").fill(code);
  await page.getByTestId("redeem-submit").click();
  await expect(page.getByTestId("redeem-done")).toBeVisible();
}

test.describe("a first purchase", () => {
  test("says the coupon of the account, the balance and the total, and that is what is charged", async ({
    page,
    request,
  }) => {
    await billing(request, {
      trialAvailable: false,
      providers: "fake",
      pollsToSucceed: 1,
      credit: 500,
    });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await redeem(page, "FIVEOFF");
    await open(page, AGENCY_MONTHLY);
    await expect(order(page)).toContainText("Coupon FIVEOFF");
    await expect(page.getByTestId("checkout-discount")).toHaveText("− $5");
    await expect(page.getByTestId("checkout-credit")).toHaveText("− $5");
    await expect(page.getByTestId("checkout-total")).toContainText("$39");
    await expect(pay(page)).toHaveText("Pay $39");
    // One coupon per charge, and the one of the account goes first: there is no field for another one
    await expect(page.getByTestId("coupon-open")).toHaveCount(0);
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    expect((await billing(request)).charged).toBe(3900);
  });

  test("a balance that covers it asks for no card, and nothing is charged", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, providers: "all", credit: 5000 });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await expect(page.getByTestId("owner-balance")).toHaveText(
      "You have $50 in your balance. It comes off by itself when you pay for a plan.",
    );
    await open(page, AGENCY_MONTHLY);
    await expect(page.getByTestId("checkout-credit")).toHaveText("− $49");
    await expect(page.getByTestId("checkout-total")).toContainText("$0");
    await expect(page.getByTestId("checkout-free")).toBeVisible();
    await expect(page.getByRole("radio")).toHaveCount(0);
    await pay(page).click();
    await expect(page.getByTestId("checkout-success")).toContainText("Nothing was charged.");
    const after = await billing(request);
    expect(after.payments).toHaveLength(0);
    expect(after.charged).toBe(0);
    await open(page, "/billing");
    await expect(page.getByTestId("owner-balance")).toContainText("You have $1 in your balance.");
  });

  test("the coupon of the address is quoted with the order, and one that is no good says why", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, providers: "fake" });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, `${AGENCY_MONTHLY}&coupon=SUMMER20`);
    await expect(page.getByTestId("coupon-applied")).toContainText("SUMMER20");
    await expect(page.getByTestId("checkout-total")).toContainText("$39.20");
    await page.getByTestId("coupon-remove").click();
    await expect(page.getByTestId("checkout-total")).toContainText("$49");
    await expect(page).not.toHaveURL(/coupon=/);
    await open(page, `${AGENCY_MONTHLY}&coupon=FULL`);
    await expect(page.getByText("That coupon has no uses left.")).toBeVisible();
    await expect(pay(page)).toHaveText("Pay $49");
  });

  test("a free trial says its first charge, with the balance already taken off", async ({
    page,
    request,
  }) => {
    await billing(request, { trial: "start", providers: "fake", credit: 500 });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/billing/checkout?kind=trial&plan=pro&price=1");
    await expect(page.getByTestId("checkout-total")).toContainText("$0");
    await expect(page.getByTestId("checkout-first-charge")).toHaveText("$14");
    expect((await billing(request)).payments).toHaveLength(0);
  });

  for (const theme of THEMES)
    test(`the order with every line has no violations and fits a phone (${theme})`, async ({
      page,
      request,
    }) => {
      test.setTimeout(180_000); // Five languages, two pages in each
      await billing(request, { trialAvailable: false, providers: "fake", credit: 500 });
      await refreshPrices(page);
      await useTheme(page, theme);
      await signIn(page, USERS.client);
      await redeem(page, "FIVEOFF");
      await page.setViewportSize({ width: 390, height: 844 });
      for (const code of ["en", "es", "pt-BR", "zh-CN", "ja"] as const) {
        await speak(page, code);
        await open(page, AGENCY_MONTHLY);
        await expect(page.getByTestId("checkout-credit")).toBeVisible();
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        await open(page, "/billing");
        await expect(page.getByTestId("owner-balance")).toBeVisible();
        expect(await overflow(page)).toBeLessThanOrEqual(0);
      }
      await open(page, AGENCY_MONTHLY);
      await expectNoViolations(page, `checkout ${theme}`);
      await open(page, "/billing");
      await expectNoViolations(page, `subscription ${theme}`);
    });
});

test.describe("the next charge", () => {
  test("charged by itself: how much, when and with which card, and no button to pay", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto" });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-next-charge")).toHaveText(
      /^Charged by itself: \$19 on .+ with Visa •••• \d{4}\.$/,
    );
    await expect(page.getByTestId("pay-now")).toHaveCount(0);
    // An old link to pay it says there is nothing to pay, and charges nothing
    await open(page, "/billing/checkout?kind=renew");
    await expect(page.getByTestId("checkout-owned")).toContainText("your plan renews by itself");
    await expect(pay(page)).toHaveCount(0);
  });

  test("the coupons say what happens to a plan its provider charges by itself", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto", providers: "fake" });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/billing/payments");
    await expect(page.getByTestId("coupons-by-provider")).toContainText(
      "With a coupon you pay the next period yourself",
    );
    await billing(request, { sub: "activeManual" });
    await open(page, "/billing/payments");
    await expect(page.getByTestId("coupons-card")).toBeVisible();
    await expect(page.getByTestId("coupons-by-provider")).toHaveCount(0);
  });

  test("a next period the balance covers renews by itself: nothing to pay and nothing asked", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "payDue", providers: "all", credit: 5000 });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-next-charge")).toContainText(
      /Renews by itself on .+ and you pay nothing\./,
    );
    await expect(page.getByTestId("subscription-notice")).toHaveCount(0);
    await expect(page.getByTestId("pay-now")).toHaveCount(0);
    // An old link to pay it asks no card and charges nothing
    await open(page, "/billing/checkout?kind=renew");
    await expect(page.getByTestId("checkout-owned")).toBeVisible();
    await expect(pay(page)).toHaveCount(0);
  });
});

test.describe("a payment that is still open", () => {
  /** A payment of the hosted page that nobody finished. */
  async function openPayment(
    page: Page,
    request: APIRequestContext,
  ): Promise<Billing["payments"][0]> {
    await billing(request, { trialAvailable: false, providers: "all", redirectOutcome: "never" });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await page.getByRole("radio", { name: /Card \(Stripe\)/ }).click();
    await pay(page).click();
    await expect(async () => {
      expect((await billing(request)).payments).toHaveLength(1);
    }).toPass();
    const [payment] = (await billing(request)).payments;
    if (payment === undefined) throw new Error("no payment");
    return payment;
  }

  test("a try that was refused is not an end: it says so and the person tries again in it", async ({
    page,
    request,
  }) => {
    const { id, reference } = await openPayment(page, request);
    await billing(request, { refuseTry: id });
    await open(page, `/billing/return?payment=${reference}`);
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "retry");
    await expect(page.getByTestId("return-status")).toContainText(
      "The last try did not go through",
    );
    await page.getByTestId("return-retry").click();
    await expect(page).toHaveURL(new RegExp(`/billing/payments/${String(id)}$`));
    await expect(page.getByTestId("payment-last-try")).toContainText("this payment is still open");
    await expect(page.getByTestId("payment-continue")).toBeVisible();
    await expectNoViolations(page, "payment with a refused try");
  });

  for (const [finds, words] of [
    ["succeeded", "it was already charged. Do not pay again."],
    ["unknown", "Do not pay again."],
  ] as const)
    test(`a cancel that finds it ${finds} says so and never that it was canceled`, async ({
      page,
      request,
    }) => {
      const { id } = await openPayment(page, request);
      await billing(request, { cancelFinds: finds });
      await open(page, `/billing/payments/${String(id)}`);
      await page.getByTestId("payment-cancel").click();
      await expect(page.getByTestId("payment-too-late")).toContainText(words);
      await expect(page.getByTestId("payment-continue")).toHaveCount(0);
      await expect(page.getByTestId("payment-cancel")).toHaveCount(0);
    });
});

test.describe("a pack of credits", () => {
  const PACK = "/billing/checkout?kind=pack&price=1";

  test("says the coupon of the account and the total, and that is what is charged", async ({
    page,
    request,
  }) => {
    await billing(request, { providers: "fake", pollsToSucceed: 1 });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await redeem(page, "SUMMER20");
    await open(page, PACK);
    await expect(order(page)).toContainText("Coupon SUMMER20");
    await expect(page.getByTestId("checkout-discount")).toHaveText("− $1");
    await expect(page.getByTestId("checkout-total")).toContainText("$4");
    await expect(pay(page)).toHaveText("Pay $4");
    await expectNoViolations(page, "checkout of a pack with a coupon");
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    expect((await billing(request)).charged).toBe(400);
  });

  test("a coupon for some plans takes nothing off it, and the list of coupons says what it is for", async ({
    page,
    request,
  }) => {
    await billing(request, {
      providers: "fake",
      limitCoupon: { code: "SUMMER20", plans: ["agency"] },
      credit: 900,
    });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await redeem(page, "SUMMER20");
    await expect(page.getByTestId("coupon-limits")).toHaveText("Only for Agency.");
    await open(page, PACK);
    await expect(order(page)).not.toContainText("Coupon");
    // Nor the balance, which is for the plan
    await expect(page.getByTestId("checkout-credit")).toHaveCount(0);
    await expect(pay(page)).toHaveText("Pay $5");
  });
});

test.describe("what changed a moment ago", () => {
  test("a plan bought for life in another tab is not paid again, and the screen says why", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, providers: "fake" });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await request.post(`${E2E.mockUrl}/__credits`, {
      data: {
        refuse: {
          path: "/me/subscription",
          method: "POST",
          status: 409,
          data: { reason: "lifetime_plan" },
        },
      },
    });
    await pay(page).click();
    await expect(page.getByText("You already have this plan for life")).toBeVisible();
    expect((await billing(request)).charged).toBe(0);
  });

  test("resuming a plan its provider had already ended says that the person pays, and offers it", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "ending", resumeByHand: true });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await visible(page, "button", "Resume subscription").click();
    await expect(page.locator("[data-notice=resumed]")).toContainText(
      "it is not charged by itself any more. Pay the next period before",
    );
    await expectNoViolations(page, "subscription resumed by hand");
    await page.getByTestId("pay-now").click();
    await expect(page.getByTestId("checkout-total")).toContainText("$19");
  });

  test("a late plan whose saved card failed is paid another way, and is not late any more", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "pastDueSaved", providers: "full", pollsToSucceed: 1 });
    // The web keeps the providers of a test before for a second: ask once so this page sees them all (PayPal)
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/billing");
    const notice = page.getByTestId("subscription-notice");
    await expect(notice).toContainText("Your saved card could not be charged");
    await expect(notice).toContainText("Meanwhile, we try it again on");
    await expectNoViolations(page, "subscription late because the saved card failed");
    await page.getByTestId("pay-now").click();
    await expect(pay(page)).toHaveText("Pay $19 now");
    // A transfer takes days and the card is tried again tomorrow: both would be charged
    await expect(page.getByRole("radio", { name: /PayPal/ })).toBeVisible();
    await expect(page.getByRole("radio", { name: /transfer/i })).toHaveCount(0);
    await billing(request, { providers: "fake" });
    await refreshPrices(page);
    await page.reload();
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-notice")).toHaveCount(0);
    await expect(page.getByTestId("pay-now")).toHaveCount(0);
  });

  test("a way of paying that does not renew is bought from the cards of the plans", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto", providers: "fake", manyWays: true });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    const pro = page.locator("[data-testid=choose-card][data-plan=pro]");
    await expect(pro).toHaveAttribute("data-offer", "current");
    const ways = page.getByRole("combobox", { name: "Billing period" });
    await ways.click();
    await page.getByRole("option", { name: "Every 3 months" }).click();
    await expect(pro).toHaveAttribute("data-offer", "change");
    await ways.click();
    await page.getByRole("option", { name: "3 months at once" }).click();
    await expect(pro).toHaveAttribute("data-offer", "buy");
    await expect(pro.getByTestId("price-shape")).toHaveText("for 3 months");
    await pro.getByTestId("buy-plan").click();
    await expect(page.getByTestId("checkout-takes-place")).toContainText("stays in your balance");
    await expect(pay(page)).toHaveText("Pay $48");
  });

  test("a plan paid once takes the place of the one there is: the order says it, and it is not sold again", async ({
    page,
    request,
  }) => {
    await billing(request, {
      sub: "activeAuto",
      providers: "fake",
      pollsToSucceed: 1,
      forLife: true,
    });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    const agency = page.locator("[data-testid=choose-card][data-plan=agency]");
    await agency.getByTestId("buy-plan").click();
    await expect(page.getByTestId("checkout-takes-place")).toHaveText(
      "It starts today and takes the place of your current plan. What you have not used of it stays in your balance.",
    );
    await expect(order(page)).toContainText("One payment, with no end");
    await expect(pay(page)).toHaveText("Pay $999");
    await expectNoViolations(page, "checkout of a plan for life");
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    await open(page, "/billing");
    await expect(page.getByText("No end date")).toBeVisible();
    await open(page, "/billing/plans");
    await expect(agency).toHaveAttribute("data-offer", "current");
    await expect(agency.getByTestId("buy-plan")).toHaveCount(0);
    // Back to a plan by the month: what was paid for life is not given back, and the order says so
    await page.locator("[data-testid=choose-card][data-plan=pro]").getByTestId("buy-plan").click();
    await expect(page.getByTestId("checkout-takes-place")).toContainText("is not given back");
  });

  test("a payment that came too late to change the plan is seen as balance on the way back", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, providers: "fake", pollsToSucceed: 3 });
    await refreshPrices(page);
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page).toHaveURL(/\/billing\/return/);
    await billing(request, { credit: 4900 });
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    await expect(page.getByTestId("owner-balance")).toContainText("You have $49 in your balance.");
  });
});

test("the dates of the billing are the ones of its time zone, not of the server of the web", async ({
  page,
  request,
}) => {
  await billing(request, { sub: "activeAuto" });
  await signIn(page, USERS.client);
  const said: string[] = [];
  // 25 hours apart: the same moment is never the same day in both
  for (const timezone of ["Pacific/Kiritimati", "Pacific/Pago_Pago"]) {
    await billing(request, { timezone });
    await refreshPrices(page);
    await open(page, "/billing");
    said.push((await page.getByTestId("subscription-next-charge").textContent()) ?? "");
  }
  expect(said[0]).toContain("Charged by itself");
  expect(said[0]).not.toBe(said[1]);
});
