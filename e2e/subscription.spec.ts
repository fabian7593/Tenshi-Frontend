import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  configureMock,
  inLanguage,
  open,
  overflow,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
} from "./helpers";

/** What the mock does next with the subscriptions: `sub`, `owner`, `trialAvailable`, `usage` (and the module `on`). */
const billing = async (request: APIRequestContext, data: Record<string, unknown>) =>
  (await request.post(`${E2E.mockUrl}/__billing`, { data })).json() as Promise<{
    lastCancel: { reason: string | null; comment: string | null } | null;
    lastChange: { priceId: number; status: string } | null;
  }>;

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const card = (page: Page, plan: string) =>
  page.locator(`[data-testid="choose-card"][data-plan="${plan}"]`);
const state = (page: Page) => page.getByTestId("subscription-state");

test.describe("choosing a plan and the free trial", () => {
  test("someone who chose a plan on the price page lands on it, starts the trial once and cannot start it again", async ({
    page,
    request,
    context,
  }) => {
    // The visitor chose Pro on the price page and signed up: the sign-in carries the choice
    await signIn(page, USERS.client, "/sign-in?plan=pro&price=1");
    await expect(page).toHaveURL(/\/billing\/plans/);
    await expect(page.getByTestId("chosen-plan")).toContainText("You chose Pro");
    await expect(card(page, "pro")).toHaveAttribute("data-chosen", "true");
    await expect(card(page, "free")).toHaveAttribute("data-offer", "current");
    // The cookie of the choice was used up
    await expect
      .poll(async () => (await context.cookies()).some((item) => item.name === "tenshi_plan"))
      .toBe(false);

    await card(page, "pro")
      .getByRole("button", { name: /Start free trial of 14 days/ })
      .click();
    await expect(page.getByTestId("trial-started")).toContainText("Your free trial started");
    await expect(card(page, "pro")).toHaveAttribute("data-offer", "current");

    await open(page, "/billing");
    await expect(state(page)).toHaveAttribute("data-state", "trialing");
    await expect(page.getByTestId("subscription-notice")).toContainText("Your free trial ends on");

    // The trial ended and the subscription is over: the trial does not come back
    await billing(request, { sub: "none", owner: USERS.client });
    await open(page, "/billing/plans");
    await expect(card(page, "pro")).toHaveAttribute("data-offer", "buy");
    await expect(card(page, "pro").getByTestId("trial-used")).toHaveText(
      "You already used your free trial",
    );
    await expect(page.getByRole("button", { name: /Start free trial/ })).toHaveCount(0);
  });

  test("a member without the permission of the billing only reads", async ({ page, request }) => {
    await billing(request, { sub: "activeAuto" });
    await signIn(page, "mia.member@example.com");
    await open(page, "/billing");
    await expect(state(page)).toHaveAttribute("data-state", "active");
    await expect(page.getByTestId("subscription-read-only")).toContainText("Ask the owner");
    await expect(page.getByRole("button", { name: "Cancel subscription" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Change plan" })).toHaveCount(0);
    await open(page, "/billing/plans");
    await expect(page.getByTestId("choose-read-only")).toBeVisible();
    await expect(page.getByRole("button", { name: /Change to|Start free trial/ })).toHaveCount(0);
  });

  test("without the module of the billing there is no subscription page", async ({
    page,
    request,
  }) => {
    await billing(request, { on: false });
    await signIn(page, USERS.client);
    const response = await page.goto("/billing");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("link", { name: "Subscription", exact: true })).toHaveCount(0);
  });
});

test.describe("changing the plan", () => {
  test("a downgrade waits for the end of the period and can be undone", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "agencyActive" });
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    await expect(card(page, "agency")).toHaveAttribute("data-offer", "current");
    await card(page, "pro").getByRole("button", { name: "Change to Pro" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("You move down at the end of the period you already paid");
    await expect(dialog.getByTestId("change-quote")).toContainText("Nothing is charged");
    await dialog.getByRole("button", { name: "Confirm change" }).click();
    await expect(page.getByText(/^The change is set for/)).toBeVisible();

    await open(page, "/billing");
    const scheduled = page.getByTestId("subscription-scheduled");
    await expect(scheduled).toContainText("Changes to Pro on");
    await scheduled.getByRole("button", { name: "Undo the change" }).click();
    await expect(page.getByText("The change of plan was undone.", { exact: true })).toBeVisible();
    await expect(page.getByTestId("subscription-scheduled")).toHaveCount(0);
  });

  test("an upgrade shows what it charges and leads to the checkout, and closing it changes nothing", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto" });
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    await card(page, "agency").getByRole("button", { name: "Change to Agency" }).click();
    const dialog = page.getByRole("dialog");
    const quote = dialog.getByTestId("change-quote");
    await expect(dialog).toContainText("You move up now");
    await expect(quote).toContainText("Charged now");
    await expect(quote).toContainText("Credit for the time you did not use");
    await expect(dialog).toContainText("The next step is to choose how to pay");
    await expect(dialog.getByRole("button", { name: "Confirm change" })).toHaveCount(0);
    await expect(dialog.getByTestId("change-pay")).toHaveAttribute(
      "href",
      /^\/billing\/checkout\?kind=change/,
    );
    await dialog.getByRole("button", { name: "Close" }).first().click();
    await expect(dialog).toHaveCount(0);
    // Nothing changed
    await open(page, "/billing");
    await expect(page.getByText("Pro", { exact: true }).first()).toBeVisible();
  });
});

test.describe("canceling and resuming", () => {
  test("cancel with a reason says until when, and the subscription can be resumed", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto" });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-renewal")).toContainText("Renews by itself on");
    await expect(page.getByTestId("subscription-renewal")).toContainText("Visa");
    await page.getByRole("button", { name: "Cancel subscription" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("You keep your access until");
    await dialog.getByRole("combobox", { name: /Why are you leaving/ }).click();
    await page.getByRole("option", { name: "It is too expensive" }).click();
    await dialog.getByRole("button", { name: "Cancel subscription" }).click();
    await expect(
      page.getByText(/^Subscription canceled\. You keep your access until/),
    ).toBeVisible();
    await expect(state(page)).toHaveAttribute("data-state", "ending");
    await expect(page.getByTestId("subscription-notice")).toContainText(
      "Your subscription ends on",
    );
    expect((await billing(request, {})).lastCancel?.reason).toBe("too_expensive");

    await page.getByRole("button", { name: "Resume subscription" }).click();
    await expect(
      page.getByText("Subscription resumed. It renews as usual.", { exact: true }),
    ).toBeVisible();
    await expect(state(page)).toHaveAttribute("data-state", "active");
    await expect(page.getByTestId("subscription-notice")).toHaveCount(0);
  });

  test("a payment that is paid by hand never invents a card", async ({ page, request }) => {
    await billing(request, { sub: "activeManual" });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    const renewal = page.getByTestId("subscription-renewal");
    await expect(renewal).toContainText("You pay each period yourself");
    await expect(renewal).not.toContainText("Visa");
  });
});

test.describe("a plan the platform gave", () => {
  test("the billing page says it is free and until when, with nothing to cancel, pay or resume", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "gift" });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    const gift = page.getByTestId("subscription-gift");
    await expect(gift).toContainText("You have the Pro plan for free, a gift from the platform.");
    await expect(page.getByTestId("subscription-gift-end")).toHaveText("It has no end date.");
    await expect(gift).toContainText("If you buy a plan, it takes the place of this one.");
    await expect(page.getByTestId("subscription-renewal")).toHaveCount(0);
    await expect(page.getByTestId("subscription-notice")).toHaveCount(0);
    for (const name of ["Cancel subscription", "Resume subscription"])
      await expect(page.getByRole("button", { name })).toHaveCount(0);

    await billing(request, { sub: "giftUntil" });
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-gift-end")).toContainText("It lasts until");
  });

  test("buying a plan takes its place: no trial, and the order says it before paying", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "giftUntil" });
    await signIn(page, USERS.client);
    await open(page, "/billing");
    await page.getByRole("link", { name: "See plans" }).click();
    await expect(page.getByTestId("choose-gift")).toContainText(
      "You have Pro for free. If you buy a plan, it replaces the free one right away.",
    );
    await expect(page.getByRole("button", { name: /Start free trial|Change to/ })).toHaveCount(0);
    await expect(card(page, "agency")).toHaveAttribute("data-offer", "buy");
    await card(page, "agency").getByRole("link").first().click();
    await expect(page).toHaveURL(/\/billing\/checkout/);
    await expect(page.getByTestId("checkout-gift-note")).toContainText(
      "When you pay, this plan replaces the free one you have now.",
    );
  });

  test("fits in Japanese at 1366 and on a phone, and a member only reads", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "gift" });
    await signIn(page, USERS.client);
    await inLanguage(page, "日本語", "ja");
    for (const width of [1366, 390]) {
      await page.setViewportSize({ width, height: 844 });
      for (const path of ["/billing", "/billing/plans"]) {
        await open(page, path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        expect(await overflow(page), `${path} ${String(width)}`).toBeLessThanOrEqual(0);
      }
    }
    await page.context().clearCookies();
    await signIn(page, "mia.member@example.com");
    await open(page, "/billing");
    await expect(page.getByTestId("subscription-gift")).toBeVisible();
    await expect(page.getByTestId("subscription-read-only")).toContainText("Ask the owner");
    await expect(page.getByRole("link", { name: "See plans" })).toHaveCount(0);
  });

  for (const theme of THEMES) {
    test(`has no accessibility violations in ${theme}`, async ({ page, request }) => {
      await useTheme(page, theme);
      await billing(request, { sub: "giftUntil" });
      await signIn(page, USERS.client);
      for (const path of ["/billing", "/billing/plans"]) {
        await open(page, path);
        await expectNoViolations(page, `gift ${path} (${theme})`);
      }
    });
  }
});

test.describe("usage", () => {
  test("at 80 % a bar warns and at 100 % the limit is named with a way to change plan", async ({
    page,
    request,
  }) => {
    await billing(request, { sub: "activeAuto", usage: "warn" });
    await signIn(page, USERS.client);
    await open(page, "/billing/usage");
    await expect(
      page.locator('[data-testid="usage-metric"][data-level="warning"]').first(),
    ).toBeVisible();
    await expect(page.getByTestId("limit-reached")).toHaveCount(0);

    await billing(request, { usage: "full" });
    await open(page, "/billing/usage");
    await expect(
      page.locator('[data-testid="usage-metric"][data-level="danger"]').first(),
    ).toBeVisible();
    const reached = page.getByTestId("limit-reached").first();
    await expect(reached).toHaveAttribute("data-kind", "upgrade");
    await reached.getByRole("link", { name: "Change plan" }).click();
    await expect(page).toHaveURL(/\/billing\/plans$/);
  });
});

test.describe("the screens hold up", () => {
  test("hold on a phone with no horizontal scroll", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await billing(request, { sub: "scheduled", usage: "warn" });
    await signIn(page, USERS.client);
    for (const path of ["/billing", "/billing/usage", "/billing/plans"]) {
      await open(page, path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      expect(await overflow(page), path).toBeLessThanOrEqual(0);
    }
    await open(page, "/billing");
    await page.getByRole("button", { name: "Undo the change" }).waitFor();
    await page.getByRole("button", { name: "Cancel subscription" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`have no accessibility violations in ${theme}`, async ({ page, request }) => {
      await useTheme(page, theme);
      await billing(request, { sub: "pastDueAuto", usage: "full" });
      await signIn(page, USERS.client);
      for (const path of ["/billing", "/billing/usage", "/billing/plans"]) {
        await open(page, path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoViolations(page, `${path} (${theme})`);
      }
      await open(page, "/billing/plans");
      await card(page, "agency").getByRole("button", { name: "Change to Agency" }).click();
      await expect(page.getByTestId("change-quote")).toBeVisible();
      await expectNoViolations(page, `the quote (${theme})`, true);
      await page.keyboard.press("Escape");
      await open(page, "/billing");
      await page.getByRole("button", { name: "Cancel subscription" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page, `the cancel dialog (${theme})`, true);
    });
  }

  test("the main path works with the keyboard alone", async ({ page, request }) => {
    await billing(request, { sub: "none" });
    await signIn(page, USERS.client);
    await open(page, "/billing/plans");
    await page.locator("body").press("Tab");
    let reached = false;
    for (let step = 0; step < 60 && !reached; step += 1) {
      const name = await page.evaluate(() =>
        (document.activeElement as HTMLElement).textContent.trim(),
      );
      if (/^Start free trial of 14 days/.test(name)) reached = true;
      else await page.keyboard.press("Tab");
    }
    expect(reached).toBe(true);
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("trial-started")).toBeVisible();
    await open(page, "/billing");
    await expect(state(page)).toHaveAttribute("data-state", "trialing");
  });
});

test.describe("a company that was suspended", () => {
  test("sends its people to sign in with a notice that says why", async ({
    page,
    browser,
    request,
  }) => {
    // The access token is renewed on the next page, and that is when the backend says why the session ended
    await configureMock(request, { accessTtl: 30 });
    const member = await browser.newContext({ baseURL: E2E.webOrigin });
    const memberPage = await member.newPage();
    await signIn(memberPage, "mia.member@example.com");
    await open(memberPage, "/billing");

    await signIn(page, "sue.super@example.com");
    await open(page, "/platform/organizations/org-1");
    await page.getByRole("button", { name: "Suspend" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("textbox").fill("Unpaid invoice 2026-11");
    await dialog.getByRole("button", { name: "Suspend company" }).click();
    await expect(page.getByTestId("suspended-alert")).toBeVisible();

    await memberPage.goto("/billing");
    await expect(memberPage).toHaveURL(/\/sign-in\?support=suspended/);
    await expect(memberPage.getByText("The company you were in was suspended")).toBeVisible();
    await member.close();
  });
});
