import type { Page } from "@playwright/test";
import { sessionInCompany } from "./accounts";
import { dig } from "./api";
import { adminToken, archivePlan, type PlanFixture } from "./platform";
import { expect, test, TEST_PASSWORD } from "./fixtures";
import { open, otherDevice, refreshPrices, signIn } from "./ui";

/**
 * The first path of the suite, in two steps that depend on each other: the super admin makes a paid plan in the editor of
 * plans, and a visitor chooses it on the price page, signs up with the terms, confirms with the link of the email, signs
 * in on another device, makes the company, lands on the plan chosen and pays with the card of the fake provider.
 */
test.describe.configure({ mode: "serial" });

const state: { plan: PlanFixture | null; monthlyId: number; yearlyId: number } = {
  plan: null,
  monthlyId: 0,
  yearlyId: 0,
};

const card = (page: Page, code: string) =>
  page.locator(`[data-testid="price-card"][data-plan="${code}"]`);

test("the super admin makes a paid plan with a monthly and a yearly price, and it is on the price page", async ({
  page,
  real,
}) => {
  const { superAdmin, runId } = real.settings;
  const code = `e2e-${runId}-ui`;
  const name = `E2E Studio ${runId}`;
  await adminToken(real);
  await signIn(page, superAdmin.email, superAdmin.password);

  await open(page, "/platform/plans/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Code", { exact: true }).fill(code);
  await page
    .getByLabel("Description", { exact: true })
    .fill("A paid plan made by the end-to-end tests.");
  // The monthly price, with seven days of free trial
  await page.getByLabel("Amount", { exact: true }).fill("12.00");
  await expect(page.getByText(/It will be saved as \$12/)).toBeVisible();
  await page.getByLabel("Free trial (days)").fill("7");
  await page.getByRole("button", { name: "Create plan" }).click();
  await expect(page).toHaveURL(/\/platform\/plans$/);
  // The list grows with every run, so the plan is found by its code and opened by its id
  const created = await real.api.checked("/plans");
  const known = (created.body as { data: { plans: { id: number; code: string }[] } }).data.plans;
  const id = known.find((plan) => plan.code === code)?.id ?? 0;
  expect(id).toBeGreaterThan(0);
  await open(page, `/platform/plans/${String(id)}`);

  // The yearly price, with no trial
  await page.getByRole("button", { name: "Add a price" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("Amount", { exact: true }).fill("120");
  await dialog.getByRole("combobox", { name: "Period" }).click();
  await page.getByRole("option", { name: "Year" }).click();
  await dialog.getByRole("button", { name: "Add price" }).click();
  await expect(dialog).toHaveCount(0);
  const rows = page.getByTestId("price-row");
  await expect(rows).toHaveCount(2);
  await expect(rows.filter({ hasText: "$12 per month" })).toContainText("7 days");
  await expect(rows.filter({ hasText: "$120 per year" })).toHaveCount(1);

  // The plan in the backend has the two prices, and the answer fits the contract
  const listed = await real.api.checked("/plans");
  const plans = (
    listed.body as {
      data: { plans: { code: string; prices: { id: number; interval: string }[] }[] };
    }
  ).data.plans;
  const made = plans.find((plan) => plan.code === code);
  expect(made?.prices.map((price) => price.interval).sort()).toEqual(["month", "year"]);
  state.plan = { id, code, name, priceIds: made?.prices.map((price) => price.id) ?? [] };
  state.monthlyId = made?.prices.find((price) => price.interval === "month")?.id ?? 0;
  state.yearlyId = made?.prices.find((price) => price.interval === "year")?.id ?? 0;

  // It shows on /pricing once the list is read again, as a visitor sees it: the free days are offered to visitors and to
  // customers who did not use them, never to the super admin
  await page.context().clearCookies();
  await refreshPrices(page);
  await open(page, "/pricing");
  await expect(card(page, code)).toBeVisible();
  await expect(card(page, code).getByTestId("price-amount")).toHaveText("$12");
  await expect(card(page, code).getByTestId("price-trial")).toContainText("7 days free");
  await page.getByRole("button", { name: "Yearly" }).click();
  await expect(card(page, code).getByTestId("price-amount")).toHaveText("$120");
});

test("a visitor chooses the plan, signs up with the terms, confirms, and pays on another device", async ({
  page,
  browser,
  real,
  guard,
}) => {
  const plan = state.plan;
  if (plan === null) throw new Error("The plan of the first test is missing");
  const email = real.email();

  // The price page, the yearly price (it has no trial, so it is bought)
  await refreshPrices(page);
  await open(page, "/pricing");
  await page.getByRole("button", { name: "Yearly" }).click();
  await card(page, plan.code)
    .getByRole("link", { name: `Choose ${plan.name}` })
    .click();
  await expect(page).toHaveURL(
    new RegExp(`/register\\?plan=${plan.code}&price=${state.yearlyId}$`),
  );
  await expect(page.getByText(`You chose the ${plan.name} plan`)).toBeVisible();

  // The sign-up needs the terms: nothing is sent without both boxes
  await page.getByLabel("First name").fill("Vera");
  await page.getByLabel("Last name").fill("Visitor");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("You need to accept this to continue.").first()).toBeVisible();
  await page.getByLabel(/I accept the terms of service/).check();
  await page.getByLabel(/I accept the privacy policy/).check();
  const before = real.emailsBefore(email);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  // The link of the email confirms the account
  const link = await real.linkFor(email, /\/confirm\//, before);
  await open(page, link);
  await expect(page.getByRole("heading", { name: "Your account is confirmed" })).toBeVisible();

  // Another device: a browser context with no cookie. The plan chosen lives on the server
  const second = await otherDevice(browser, real.settings.webOrigin);
  guard.watch(second.context());
  await signIn(second, email, TEST_PASSWORD);
  await expect(second).toHaveURL(/\/welcome$/);
  await second.getByLabel("Company name", { exact: true }).fill("Visitor Studio");
  await second.getByRole("button", { name: "Create company" }).click();
  await expect(second).toHaveURL(/\/billing\/plans/);
  await expect(second.getByTestId("chosen-plan")).toContainText(`You chose ${plan.name}`);
  const chosen = second.locator(`[data-testid="choose-card"][data-plan="${plan.code}"]`);
  await expect(chosen).toHaveAttribute("data-chosen", "true");

  // The checkout: the card of the fake provider that works, charged at once
  await chosen.getByTestId("buy-plan").click();
  await expect(second).toHaveURL(/\/billing\/checkout\?kind=buy/);
  await expect(second.getByTestId("checkout-total")).toContainText("$120");
  await second.getByTestId("test-cards").getByRole("combobox").click();
  await second.getByRole("option", { name: "Card that works" }).click();
  await second.getByTestId("checkout-pay").click();
  await expect(second.getByTestId("checkout-success")).toContainText("Payment confirmed");

  await open(second, "/billing");
  await expect(second.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  await expect(second.getByText("$120 per year")).toBeVisible();

  // What the backend says matches the contract, now with a subscription
  const token = await sessionInCompany(real.api, email, TEST_PASSWORD);
  await real.api.checkCore(token);
  const subscription = await real.api.checked("/me/subscription", { token });
  expect(dig(subscription.body, "data", "subscription", "status")).toBe("active");
  await second.context().close();

  // The plan stops being sold (archived, never deleted), so the price page of the next run stays short
  await archivePlan(real, plan);
});
