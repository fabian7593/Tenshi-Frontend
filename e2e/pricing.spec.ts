import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E } from "./env";
import { expectNoViolations } from "./axe";
import {
  THEMES,
  USERS,
  emailTokens,
  open,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
} from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const billing = (
  request: APIRequestContext,
  data: {
    on?: boolean;
    trial?: "end" | "start";
    empty?: boolean;
    noYearly?: boolean;
    manyWays?: boolean;
    forLife?: boolean;
  },
) => request.post(`${E2E.mockUrl}/__billing`, { data });

const cards = (page: Page) => page.getByTestId("price-card");
const card = (page: Page, code: string) =>
  page.locator(`[data-testid="price-card"][data-plan="${code}"]`);
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("the price page", () => {
  test("a visitor sees the public plans and their prices without a session", async ({ page }) => {
    await open(page, "/pricing");
    await expect(page.getByRole("heading", { name: "Plans and prices", level: 1 })).toBeVisible();
    // Free, Pro and Agency: the private plan is not on the page
    await expect(cards(page)).toHaveCount(3);
    await expect(card(page, "partner")).toHaveCount(0);
    await expect(card(page, "free").getByTestId("price-amount")).toHaveText("Free");
    await expect(card(page, "pro").getByTestId("price-amount")).toHaveText("$19");
    await expect(card(page, "pro").getByTestId("price-shape")).toHaveText("per month");
    await expect(card(page, "agency").getByTestId("price-amount")).toHaveText("$49");
    // Limits and features come from the plan
    await expect(card(page, "pro")).toContainText("100 exports per month");
    await expect(card(page, "pro")).toContainText("Up to 8 people");
    await expect(card(page, "pro")).toContainText("Your logo and colors");
    await expect(card(page, "agency")).toContainText("Up to 3 client workspaces");
    // The card in the middle stands out, and the default plan says it is for everyone
    await expect(card(page, "pro")).toHaveAttribute("data-featured", "true");
    await expect(card(page, "free")).not.toHaveAttribute("data-featured", "true");
    await expect(card(page, "free")).toContainText("Included for everyone");
    // No session, no login wall: the page did not send the visitor anywhere
    await expect(page).toHaveURL(/\/pricing$/);
  });

  test("a search engine may show the public pages, with what they are about, and no other", async ({
    page,
  }) => {
    const robots = page.locator('meta[name="robots"]');
    const description = page.locator('meta[name="description"]');
    for (const path of ["/pricing", "/terms", "/privacy", "/register", "/sign-in"]) {
      await open(page, path);
      await expect(robots, path).toHaveAttribute("content", "index, follow");
      await expect(description, path).toHaveAttribute("content", /\S/);
    }
    await open(page, "/forgot-password");
    await expect(robots).toHaveAttribute("content", "noindex, nofollow");
  });

  test("the monthly and yearly selector switches the prices", async ({ page }) => {
    await open(page, "/pricing");
    const monthly = page.getByRole("button", { name: "Monthly" });
    const yearly = page.getByRole("button", { name: "Yearly" });
    await expect(monthly).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByText(/Save up to 16% paying several months/)).toBeVisible();
    await yearly.click();
    await expect(yearly).toHaveAttribute("aria-pressed", "true");
    await expect(card(page, "pro").getByTestId("price-amount")).toHaveText("$190");
    await expect(card(page, "pro").getByTestId("price-shape")).toHaveText("per year");
    await expect(card(page, "agency").getByTestId("price-amount")).toHaveText("$490");
    // The free plan has no yearly price: it stays free
    await expect(card(page, "free").getByTestId("price-amount")).toHaveText("Free");
    await monthly.click();
    await expect(card(page, "pro").getByTestId("price-amount")).toHaveText("$19");
  });

  test("every way of paying on sale can be found, also the ones that do not renew", async ({
    page,
    request,
  }) => {
    await billing(request, { manyWays: true });
    await refreshPrices(page);
    await open(page, "/pricing");
    const ways = page.getByRole("combobox", { name: "Billing period" });
    await expect(ways).toHaveText("Monthly");
    await ways.click();
    await expect(page.getByRole("option")).toHaveText([
      "Monthly",
      "Yearly",
      "Every 3 months",
      "3 months at once",
      "One-time payment",
    ]);
    await page.getByRole("option", { name: "One-time payment" }).click();
    const pro = card(page, "pro");
    await expect(pro.getByTestId("price-amount")).toHaveText("$399");
    await expect(pro.getByTestId("price-shape")).toHaveText("one-time payment");
    // The free days are of the monthly price: the card, its button and its address are the ones of what it shows
    await expect(pro.getByTestId("price-trial")).toHaveText("");
    await expect(pro.getByRole("link")).toHaveText("Choose Pro");
    await expect(pro.getByRole("link")).toHaveAttribute("href", /price=31/);
    // A plan without that way of paying shows its own price
    await expect(card(page, "agency").getByTestId("price-amount")).toHaveText("$49");
    await expectNoViolations(page, "price page with many ways of paying");
    // The way chosen here is the one the person finds after signing in
    await page.context().clearCookies();
    await pro.getByRole("link").click();
    await expect(page).toHaveURL(/\/register\?.*price=31/);
  });

  test("three ways of paying fit in one line of a phone", async ({ page, request }) => {
    await billing(request, { forLife: true });
    await refreshPrices(page);
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/pricing");
    const ways = page.getByRole("group", { name: "Billing period" });
    // Agency is for life only, and Pro monthly or yearly: the options are the ones of all the plans
    await expect(ways.getByRole("button")).toHaveText(["Monthly", "Yearly", "One-time payment"]);
    await ways.getByRole("button", { name: "One-time payment" }).click();
    await expect(card(page, "agency").getByTestId("price-amount")).toHaveText("$999");
    expect(await overflow(page)).toBe(0);
  });

  test("without a yearly price there is no selector", async ({ page, request }) => {
    await billing(request, { noYearly: true });
    await refreshPrices(page);
    await open(page, "/pricing");
    await expect(cards(page)).toHaveCount(3);
    await expect(page.getByRole("button", { name: "Yearly" })).toHaveCount(0);
    await expect(page.getByRole("group", { name: "Billing period" })).toHaveCount(0);
    await expect(card(page, "pro").getByTestId("price-amount")).toHaveText("$19");
  });

  test("the trial text follows the setting of the whole app", async ({ page, request }) => {
    await open(page, "/pricing");
    await expect(card(page, "pro").getByTestId("price-trial")).toHaveText(
      "14 days free, no card needed",
    );
    await expect(card(page, "pro").getByRole("link", { name: "Start free trial" })).toBeVisible();
    // A plan without a trial says nothing about one
    await expect(card(page, "agency").getByTestId("price-trial")).toHaveText("");

    await billing(request, { trial: "start" });
    await open(page, "/pricing");
    const note = card(page, "pro").getByTestId("price-trial");
    await expect(note).toContainText(
      "14 days free. We ask for your card now and charge nothing until",
    );
    await expect(note).not.toContainText("no card needed");
  });

  test("a visitor who chooses a plan reaches the sign-up with it, and it survives the confirmation", async ({
    page,
    request,
    context,
  }) => {
    await open(page, "/pricing");
    await card(page, "pro").getByRole("link", { name: "Start free trial" }).click();
    await expect(page).toHaveURL(/\/register\?plan=pro&price=1$/);
    await expect(page.getByText("You chose the Pro plan")).toBeVisible();

    await page.getByLabel("First name").fill("Nina");
    await page.getByLabel("Last name").fill("Nuevo");
    await page.getByLabel("Email", { exact: true }).fill("nina.plan@example.com");
    await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    // The choice waits in a small cookie of the web (two ids, nothing personal)
    const saved = (await context.cookies()).find((item) => item.name === "tenshi_plan");
    expect(decodeURIComponent(saved?.value ?? "")).toBe("pro:1");
    expect(saved?.httpOnly).toBe(true);

    // The link of the email opens later, in a fresh page: the way to sign in still carries the plan
    const { register } = await emailTokens(request);
    expect(register).not.toBeNull();
    await open(page, `/confirm/${register ?? ""}`);
    await expect(page.getByRole("heading", { name: "Your account is confirmed" })).toBeVisible();
    const signInLink = page.getByRole("link", { name: "Go to sign in" });
    await expect(signInLink).toHaveAttribute("href", "/sign-in?plan=pro&price=1");
    await signInLink.click();
    await expect(page).toHaveURL(/\/sign-in\?plan=pro&price=1$/);
    await expect(page.locator('input[name="plan"]')).toHaveValue("pro");
    await expect(page.locator('input[name="price"]')).toHaveValue("1");
  });

  test("a plan that is not on the page is dropped from the sign-up, and a free plan carries no price", async ({
    page,
  }) => {
    await open(page, "/register?plan=partner&price=9");
    await expect(page.getByText(/You chose the/)).toHaveCount(0);
    await expect(page.locator('input[name="plan"]')).toHaveCount(0);
    await open(page, "/register?plan=%3Cscript%3E&price=abc");
    await expect(page.locator('input[name="plan"]')).toHaveCount(0);

    await open(page, "/pricing");
    await card(page, "free").getByRole("link", { name: "Start free" }).click();
    await expect(page).toHaveURL(/\/register\?plan=free$/);
    await expect(page.getByText("You chose the Free plan")).toBeVisible();
  });

  test("someone who is signed in goes to the plan chooser", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/pricing");
    await card(page, "agency").getByRole("link", { name: "Choose Agency" }).click();
    await expect(page).toHaveURL(/\/billing\/plans\?plan=agency&price=3$/);
  });

  test("without the module billing there is no price page and no link to it", async ({
    page,
    request,
  }) => {
    await billing(request, { on: false });
    const response = await page.goto("/pricing");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("link", { name: /pricing|plans/i })).toHaveCount(0);

    // The platform does not offer the plan screens either
    await signIn(page, USERS.superAdmin);
    await open(page, "/app");
    await expect(page.getByRole("link", { name: "Plans" })).toHaveCount(0);
    const plans = await page.goto("/platform/plans");
    expect(plans?.status()).toBe(404);
  });

  test("with no plan on sale the page says so briefly", async ({ page, request }) => {
    await billing(request, { empty: true });
    await refreshPrices(page);
    await open(page, "/pricing");
    await expect(page.getByRole("heading", { name: "Prices are not published yet" })).toBeVisible();
    await expect(cards(page)).toHaveCount(0);
  });

  test("the page holds on a phone with no sideways scroll", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await open(page, "/pricing");
    await expect(cards(page)).toHaveCount(3);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Yearly" }).click();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`the page has no accessibility violations (${theme})`, async ({ page }) => {
      await useTheme(page, theme);
      await open(page, "/pricing");
      await expect(cards(page)).toHaveCount(3);
      await expectNoViolations(page, `/pricing ${theme}`);
    });
  }
});
