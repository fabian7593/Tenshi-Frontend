import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, refreshPrices, resetMock, signIn, useTheme } from "./helpers";

/** What the mock reports after each `/__billing` call: the payments it holds and how much was charged. */
interface Billing {
  payments: {
    id: number;
    reference: string;
    amount: number;
    status: string;
    provider: string;
    flow: string;
    purpose: string;
    key: string;
  }[];
  charged: number;
  paymentState: { lastConfirm: Record<string, string> | null; confirms: number };
}
const billing = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__billing`, { data })).json() as Promise<Billing>;

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const AGENCY_MONTHLY = "/billing/checkout?kind=buy&plan=agency&price=3";
const pay = (page: Page) => page.getByTestId("checkout-pay");
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** The prices are cached for a second: a change of the providers needs the copy to be read again. */
async function setUp(
  page: Page,
  request: APIRequestContext,
  data: Record<string, unknown>,
): Promise<void> {
  await billing(request, data);
  await refreshPrices(page);
}

/** Picks a test card of the fake provider in the selector. */
async function pickCard(page: Page, name: string): Promise<void> {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name }).click();
}

/**
 * Cuts the first call of the payment action: `answer` lets it reach the backend (which charges) and drops only its
 * answer; `request` drops it before it leaves. The calls after it go through. Returns the bodies of every call of the
 * action, to compare the key and the data (the same attempt sends exactly the same body).
 */
async function cutFirstCall(page: Page, what: "answer" | "request"): Promise<string[]> {
  const bodies: string[] = [];
  let cut = true;
  await page.route(/\/billing\/checkout/, async (route) => {
    const call = route.request();
    const body = call.postData() ?? "";
    // Other server actions of the page (with no payment key) are not the payment: they pass untouched
    if (
      call.method() !== "POST" ||
      call.headers()["next-action"] === undefined ||
      !body.includes('"key"')
    ) {
      await route.continue();
      return;
    }
    bodies.push(body);
    if (!cut) {
      await route.continue();
      return;
    }
    cut = false;
    if (what === "answer") await route.fetch();
    await route.abort("connectionreset");
  });
  return bodies;
}

test.describe("buying a plan", () => {
  test("a whole purchase of Pro yearly, and the plan is there on another device", async ({
    page,
    request,
    browser,
  }) => {
    await setUp(page, request, { trialAvailable: false, providers: "all", pollsToSucceed: 2 });
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    await page.getByRole("button", { name: "Yearly" }).click();
    await page.locator('[data-plan="pro"]').getByTestId("buy-plan").click();
    await expect(page).toHaveURL(/\/billing\/checkout\?kind=buy&plan=pro&price=2/);

    // The summary has the amount the backend says, and the cards come before PayPal
    await expect(page.getByTestId("checkout-total")).toContainText("190");
    const methods = page.getByRole("radio");
    await expect(methods.first()).toHaveAccessibleName(/Stripe/);
    await expect(methods.nth(1)).toHaveAccessibleName(/PayPal/);
    await expect(page.getByTestId("test-cards")).toHaveCount(0);

    // Pay on the page of the provider; the way back is not the confirmation, the backend is
    await methods.first().check();
    await pay(page).click();
    await expect(page).toHaveURL(/\/billing\/return\?payment=PAY-MK/);
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    const after = await billing(request);
    expect(after.payments).toHaveLength(1);
    expect(after.payments[0]).toMatchObject({ amount: 19000, status: "succeeded" });

    // Another device signs in and the subscription is already there
    const other = await browser.newContext({ baseURL: E2E.webOrigin });
    const second = await other.newPage();
    await signIn(second, USERS.client);
    await open(second, "/billing");
    await expect(second.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
    await other.close();
  });

  test("a declined card says why, and trying again sends a new key and works", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pickCard(page, "Card that is declined");
    await pay(page).click();
    await expect(page.getByTestId("checkout-failed")).toContainText("The card was declined");

    await pickCard(page, "Card that works");
    await pay(page).click();
    await expect(page.getByTestId("checkout-success")).toBeVisible();
    const after = await billing(request);
    expect(after.payments.map((item) => item.status)).toEqual(["failed", "succeeded"]);
    expect(after.payments[0]?.key).not.toBe(after.payments[1]?.key);
    expect(after.charged).toBe(4900);
  });

  test("an unknown result says not to pay again, and a second payment is refused with the same text", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pickCard(page, "Charged, but the answer is lost");
    await pay(page).click();
    await expect(page.getByTestId("checkout-unknown")).toContainText("Do not pay again");

    // Another try (a reload, the person is nervous): the backend answers 409 and the text is the same
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("checkout-unknown")).toContainText("Do not pay again");
    expect((await billing(request)).payments).toHaveLength(1);
  });

  test("an answer that never arrives keeps its key and data: the retry sends the same ones and nothing is charged twice", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pickCard(page, "Card that works");

    const bodies = await cutFirstCall(page, "answer");
    await pay(page).click();
    // No error screen: the page says there was no answer, the pickers are locked and the attempt is kept in the tab
    await expect(page.getByTestId("checkout-lost")).toContainText("may have gone through");
    await expect(page.getByRole("radio").first()).toBeDisabled();
    await expect(page.getByTestId("test-cards").getByRole("combobox")).toBeDisabled();
    // The backend charged (only the answer was lost)
    expect((await billing(request)).payments).toHaveLength(1);

    await pay(page).click();
    await expect(page.getByTestId("checkout-success")).toBeVisible();
    // The SAME key with the SAME data, and one single payment
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toBe(bodies[0]);
    const after = await billing(request);
    expect(after.payments).toHaveLength(1);
    expect(after.charged).toBe(4900);
  });

  test("a request that never reaches the web is found again after a reload, with the same key and data", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pickCard(page, "Card that works");
    const bodies = await cutFirstCall(page, "request");
    await pay(page).click();
    await expect(page.getByTestId("checkout-lost")).toBeVisible();
    expect((await billing(request)).payments).toHaveLength(0);

    // A reload (or a step back) finds the same attempt: locked, and it says the payment may have been made
    await page.reload();
    await expect(page.getByTestId("checkout-lost")).toContainText("may have gone through");
    await expect(page.getByTestId("test-cards").getByRole("combobox")).toBeDisabled();
    await expect(page.getByTestId("test-cards").getByRole("combobox")).toContainText(
      "Card that works",
    );

    await pay(page).click();
    await expect(page.getByTestId("checkout-success")).toBeVisible();
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toBe(bodies[0]);
    expect((await billing(request)).payments).toHaveLength(1);
  });

  test("a provider that cannot be reached says we are confirming, and the next payment is refused the same way", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pickCard(page, "The request never arrives");
    await pay(page).click();
    // As the real backend: 200 with the payment `unknown`, not an error and not a lost answer
    await expect(page.getByTestId("checkout-unknown")).toContainText("Do not pay again");
    await expect(page.getByTestId("checkout-lost")).toHaveCount(0);
    expect((await billing(request)).payments.map((item) => item.status)).toEqual(["unknown"]);

    // Then new payments are refused with `409 payment_being_verified`
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("checkout-unknown")).toContainText("Do not pay again");
    expect((await billing(request)).payments).toHaveLength(1);
  });

  test("buying with a subscription that is alive goes to the plans, where the change is made", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await expect(page).toHaveURL(/\/billing\/plans/);
    await expect(pay(page)).toHaveCount(0);
  });

  test("a double click makes one payment", async ({ page, request }) => {
    await billing(request, { trialAvailable: false, pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).dblclick();
    await expect(page).toHaveURL(/\/billing\/return/);
    expect((await billing(request)).payments).toHaveLength(1);
  });

  test("a way of paying this version cannot do yet is said so and is never a success", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, forced: "authenticate" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("checkout-unavailable")).toContainText("not available here yet");
    await expect(page.getByTestId("checkout-success")).toHaveCount(0);
  });

  test("without a way to pay there is no checkout", async ({ page, request }) => {
    await setUp(page, request, { providers: "off" });
    await signIn(page, USERS.client);
    const response = await page.goto(AGENCY_MONTHLY);
    expect(response?.status()).toBe(404);
    await open(page, "/billing/plans");
    await expect(page.getByTestId("buy-plan")).toHaveCount(0);
  });

  test("with the module billing off the checkout does not exist", async ({ page, request }) => {
    await billing(request, { on: false });
    await signIn(page, USERS.client);
    const response = await page.goto(AGENCY_MONTHLY);
    expect(response?.status()).toBe(404);
  });
});

test.describe("changing and renewing", () => {
  test("an upgrade shows the difference and pays it", async ({ page, request }) => {
    await billing(request, { sub: "activeAuto", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    await page
      .locator('[data-plan="agency"]')
      .getByRole("button", { name: "Change to Agency" })
      .click();
    await page.getByTestId("change-pay").click();
    await expect(page).toHaveURL(/\/billing\/checkout\?kind=change&price=3/);
    await expect(page.getByTestId("checkout-order")).toContainText(
      "Credit for the time you did not use",
    );
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    const after = await billing(request);
    expect(after.payments[0]?.purpose).toBe("subscription_change");
    // Only the difference: less than the whole price of Agency
    expect(after.charged).toBeGreaterThan(0);
    expect(after.charged).toBeLessThan(4900);
    await open(page, "/billing");
    await expect(page.getByText("Agency", { exact: true }).first()).toBeVisible();
  });

  test("a renewal by hand pays one more period", async ({ page, request }) => {
    await billing(request, { sub: "payDue", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await page.getByTestId("pay-now").click();
    await expect(page).toHaveURL(/\/billing\/checkout\?kind=renew/);
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    const after = await billing(request);
    expect(after.payments[0]).toMatchObject({ purpose: "subscription_renewal", amount: 1900 });
  });

  test("an annual subscription renews at its own price, not the first price of the plan", async ({
    page,
    request,
  }) => {
    // The plan sells the monthly price first (1900); the subscription is on the yearly one (19000)
    await billing(request, { sub: "payDueYearly", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await expect(page.getByText("$190 per year")).toBeVisible();
    await page.getByTestId("pay-now").click();
    await expect(page).toHaveURL(/\/billing\/checkout\?kind=renew/);
    await expect(page.getByTestId("checkout-total")).toContainText("$190");
    await expect(pay(page)).toContainText("$190");
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    const after = await billing(request);
    expect(after.payments[0]).toMatchObject({ purpose: "subscription_renewal", amount: 19000 });
  });

  test("a late renewal that the provider retries by itself has no button that leads nowhere", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "pastDueAuto" });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-notice")).toContainText("tries again by itself");
    await expect(page.getByTestId("pay-now")).toHaveCount(0);
    // Paid by hand and late: the button is there
    await billing(request, { sub: "pastDueManual" });
    await open(page, "/billing");
    await expect(page.getByTestId("pay-now")).toBeVisible();
  });

  test("a member without the permission of the billing sees no way to pay", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "payDue" });
    await signIn(page, "mia.member@example.com");
    await open(page, "/billing");
    await expect(page.getByTestId("pay-now")).toHaveCount(0);
    await open(page, "/billing/checkout?kind=renew");
    await expect(pay(page)).toHaveCount(0);
    await expect(page.getByText(/Ask the owner or an admin of the company to pay/)).toBeVisible();
    expect((await billing(request)).payments).toHaveLength(0);
  });
});

test.describe("the free trial with the card at the start", () => {
  test("saves the card and charges nothing today", async ({ page, request }) => {
    await setUp(page, request, { trial: "start", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    await page.locator('[data-plan="pro"]').getByTestId("trial-with-card").click();
    await expect(page).toHaveURL(/\/billing\/checkout\?kind=trial/);
    await expect(pay(page)).toHaveText("Save card and start the free trial");
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    await expect(page.getByTestId("return-status")).toContainText("Nothing was charged today");
    const after = await billing(request);
    expect(after.charged).toBe(0);
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "trialing");
  });

  test("a trial that was used already says so and charges nothing", async ({ page, request }) => {
    await setUp(page, request, { trial: "start" });
    await signIn(page, USERS.client);
    await open(page, "/billing/checkout?kind=trial&plan=pro&price=2");
    // The trial is used in another tab while this page is open
    await billing(request, { trialAvailable: false });
    await pay(page).click();
    await expect(page.getByTestId("checkout-trial-used")).toContainText(
      "You already used your free trial",
    );
    expect((await billing(request)).payments).toHaveLength(0);
  });
});

test.describe("coming back from the page of the provider", () => {
  test("keeps asking until the backend says it, and says so when it takes long", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, redirectOutcome: "never" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    const status = page.getByTestId("return-status");
    await expect(status).toHaveAttribute("data-view", "waiting");
    await expect(status).toHaveAttribute("data-view", "stillConfirming", { timeout: 20_000 });
    await expect(status).toContainText("You can leave this page");
    await expect(status).not.toContainText("Payment confirmed");
  });

  test("always asks the backend once to read the provider on arrival, even with no keys of Tilopay", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    // The reading of the provider settles it at once: one confirm, with no `return`, and no waiting for a webhook
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    const after = await billing(request);
    expect(after.paymentState.confirms).toBe(1);
    expect(after.paymentState.lastConfirm).toBeNull();
  });

  test("a payment that was refunded is neutral, never a success", async ({ page, request }) => {
    await billing(request, {
      trialAvailable: false,
      redirectOutcome: "refunded",
      pollsToSucceed: 1,
    });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    const status = page.getByTestId("return-status");
    await expect(status).toHaveAttribute("data-view", "refunded", { timeout: 20_000 });
    await expect(status).toContainText("This payment was refunded");
    await expect(status).not.toContainText("Payment confirmed");
  });

  test("a result that is unknown says not to pay again", async ({ page, request }) => {
    await billing(request, {
      trialAvailable: false,
      redirectOutcome: "unknown",
      pollsToSucceed: 1,
    });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "unknown", {
      timeout: 20_000,
    });
  });

  test("a failure on the page of the provider is shown, with a way to choose again", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, redirectOutcome: "failed", pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "failed", {
      timeout: 20_000,
    });
    await expect(page.getByTestId("return-continue")).toHaveAttribute("href", "/billing/plans");
  });

  test("anybody can open the address, and it confirms nothing by itself", async ({
    page,
    request,
  }) => {
    await billing(request, { trialAvailable: false, redirectOutcome: "never" });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    await pay(page).click();
    await expect(page).toHaveURL(/\/billing\/return\?payment=(PAY-MK\d+)/);
    const reference = /payment=(PAY-MK\d+)/.exec(page.url())?.[1] ?? "";
    // The keys Tilopay adds go to the backend; nothing else does
    await open(page, `/billing/return?payment=${reference}&token=abc&code=1&evil=x&brand=visa`);
    await expect
      .poll(async () => (await billing(request)).paymentState.lastConfirm)
      .toEqual({
        token: "abc",
        code: "1",
        brand: "visa",
      });
    await expect(page.getByTestId("return-status")).not.toHaveAttribute("data-view", "success");
    // A reference that is not mine is not found
    await open(page, "/billing/return?payment=PAY-NOTMINE1");
    await expect(page.getByText("We did not find that payment")).toBeVisible();
  });

  test("the canceled page leads to the plans with a notice", async ({ page, request }) => {
    await billing(request, { trialAvailable: false });
    await signIn(page, USERS.client);
    await open(page, "/billing/plans?canceled=1");
    await expect(page.getByTestId("checkout-canceled")).toContainText("Nothing was charged");
  });
});

test.describe("layout, themes and keyboard", () => {
  test("the checkout and the return page fit 390 px wide", async ({ page, request }) => {
    await billing(request, { trialAvailable: false, providers: "all", pollsToSucceed: 1 });
    await page.setViewportSize({ width: 390, height: 800 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    expect(await overflow(page)).toBe(0);
    await page.getByRole("radio").first().check();
    await pay(page).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    expect(await overflow(page)).toBe(0);
  });

  for (const theme of THEMES) {
    test(`the checkout and the return page have no accessibility violations (${theme})`, async ({
      page,
      request,
    }) => {
      await billing(request, { trialAvailable: false, redirectOutcome: "never" });
      await signIn(page, USERS.client);
      // The sign-in applies the theme of the account: the one under test is set after it
      await useTheme(page, theme);
      await open(page, AGENCY_MONTHLY);
      await expectNoViolations(page, `checkout ${theme}`);
      await pay(page).click();
      await expect(page.getByTestId("return-status")).toBeVisible();
      await expectNoViolations(page, `return ${theme}`);
    });
  }

  test("the main path works with the keyboard alone", async ({ page, request }) => {
    await billing(request, { trialAvailable: false, pollsToSucceed: 1 });
    await signIn(page, USERS.client);
    await open(page, AGENCY_MONTHLY);
    for (let step = 0; step < 40; step += 1) {
      const onPay = await page.evaluate(
        () => document.activeElement?.getAttribute("data-testid") === "checkout-pay",
      );
      if (onPay) break;
      await page.keyboard.press("Tab");
    }
    await expect(pay(page)).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
  });
});
