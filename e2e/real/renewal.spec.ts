import { createOwner, subscribe } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { charges, expectPaid, paid, payWithCard, planCard, sessionIn, usd } from "./journey";
import { archivePlan, createPlan, sharedPlans } from "./platform";
import {
  JOB_WAIT,
  ageFailure,
  breakSavedCard,
  endPeriod,
  subscriptionOf,
  waitForRenewal,
  waitForStatus,
  withJob,
} from "./time";
import { open, refreshPrices, signIn } from "./ui";

/**
 * The day a period ends, with the job of the backend doing its work: the saved card is charged by itself; when it fails
 * the company keeps its access for some days and pays with another card; when nobody pays it goes to the free plan; and a
 * balance that covers the price renews the plan with nothing to pay.
 */
const PRICE = 2600;

test("the saved card fails, the company keeps its access, pays with another card, and that one renews by itself", async ({
  page,
  real,
}) => {
  test.setTimeout(withJob(2));
  const plan = await createPlan(real, {
    label: "renew",
    prices: [{ amount: PRICE, interval: "month" }],
  });
  const owner = await createOwner(real, "Late Co");
  await subscribe(real.api, owner, { code: plan.code, priceId: plan.priceIds[0] ?? 0 });
  await breakSavedCard(real, owner.orgId);
  await endPeriod(real, owner.orgId);
  await waitForStatus(real, owner.orgId, "past_due");

  // It is late and still works: the screen says until when, and when the card is tried again
  await signIn(page, owner.email, owner.password);
  await open(page, "/billing");
  const state = page.getByTestId("subscription-state");
  await expect(state).toHaveAttribute("data-state", "pastDue");
  const notice = page.getByTestId("subscription-notice");
  await expect(notice).toContainText("Your saved card could not be charged.");
  await expect(notice).toContainText("You keep your access until");
  await expect(notice).toContainText("Meanwhile, we try it again on");
  await expect(page.getByText(plan.name).first()).toBeVisible();
  const token = await sessionIn(real.api, owner.email, owner.orgId);
  await expectPaid(real.api, token, [PRICE]);
  const tried = await charges(real.api, token);
  expect(tried.filter((item) => item.status === "failed").map((item) => item.amount)).toEqual([
    PRICE,
  ]);

  // Another card
  await page.getByTestId("pay-now").click();
  await expect(page).toHaveURL(/\/billing\/checkout\?kind=renew/);
  await expect(page.getByTestId("checkout-total")).toContainText(usd(PRICE));
  await payWithCard(page);
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");
  await page.reload();
  await page.waitForLoadState("networkidle");
  await open(page, "/billing");
  await expect(state).toHaveAttribute("data-state", "active");
  await expect(notice).toHaveCount(0);
  await expectPaid(real.api, token, [PRICE, PRICE]);
  const now = await subscriptionOf(real, owner.orgId);
  expect(now?.past_due_since).toBeNull();

  // The next period is charged to the new card by itself, once
  await endPeriod(real, owner.orgId);
  await waitForRenewal(real, owner.orgId);
  await expectPaid(real.api, token, [PRICE, PRICE, PRICE]);
  await open(page, "/billing");
  await expect(page.getByTestId("subscription-next-charge")).toContainText(
    `Charged by itself: ${usd(PRICE)}`,
  );
  await archivePlan(real, plan);
});

test("when nobody pays in the days of grace the plan ends, and buying it again brings it back", async ({
  page,
  real,
}) => {
  test.setTimeout(withJob(3));
  const plan = await createPlan(real, {
    label: "lapse",
    prices: [{ amount: PRICE, interval: "month" }],
  });
  const owner = await createOwner(real, "Lapsed Co");
  await subscribe(real.api, owner, { code: plan.code, priceId: plan.priceIds[0] ?? 0 });
  await breakSavedCard(real, owner.orgId);
  await endPeriod(real, owner.orgId);
  await waitForStatus(real, owner.orgId, "past_due");
  await ageFailure(real, owner.orgId, 10);
  await waitForStatus(real, owner.orgId, null);

  await signIn(page, owner.email, owner.password);
  await open(page, "/billing");
  await expect(page.getByTestId("subscription-free")).toBeVisible();
  const token = await sessionIn(real.api, owner.email, owner.orgId);
  expect(paid(await charges(real.api, token))).toHaveLength(1);

  await refreshPrices(page);
  await open(page, "/billing/plans");
  await planCard(page, plan.code).getByTestId("buy-plan").click();
  await expect(page.getByTestId("checkout-total")).toContainText(usd(PRICE));
  await payWithCard(page);
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");
  await open(page, "/billing");
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  await expectPaid(real.api, token, [PRICE, PRICE]);
  await archivePlan(real, plan);
});

test("a balance that covers the next period renews the plan by itself and nothing is charged", async ({
  page,
  real,
}) => {
  test.setTimeout(withJob(1));
  // A year of $150 that moves to a plan of $50 a month the same day: what is left of the year stays as a balance
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Balance Co");
  await subscribe(real.api, owner, {
    code: plans.trial.code,
    priceId: plans.trial.priceIds[1] ?? 0,
  });
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, "/billing/plans");
  await page.getByRole("button", { name: "Monthly" }).click();
  await planCard(page, plans.top.code)
    .getByRole("button", { name: `Change to ${plans.top.name}` })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByTestId("change-quote")).toContainText("Charged now");
  await expect(dialog.getByTestId("change-quote")).toContainText(usd(0));
  await dialog.getByRole("button", { name: "Confirm change" }).click();
  await expect(page.getByText("Plan changed.", { exact: true })).toBeVisible();

  const token = await sessionIn(real.api, owner.email, owner.orgId);
  const mine = async () => (await real.api.checked("/me/subscription", { token })).body;
  const balance = async () => Number(dig(await mine(), "data", "owner_credit", 0, "amount") ?? 0);
  const before = await balance();
  expect(before).toBeGreaterThan(5000);
  expect(dig(await mine(), "data", "subscription", "next_charge", "charged_by")).toBe("none");
  expect(dig(await mine(), "data", "subscription", "next_charge", "total")).toBe(0);

  await open(page, "/billing");
  await expect(page.getByTestId("owner-balance")).toContainText(
    `You have ${usd(before)} in your balance.`,
  );
  await expect(page.getByTestId("subscription-next-charge")).toContainText("you pay nothing");

  // The month ends: the balance pays it, once, and the card is not touched
  await endPeriod(real, owner.orgId);
  await waitForRenewal(real, owner.orgId);
  await expect.poll(balance, JOB_WAIT).toBe(before - 5000);
  const charged = paid(await charges(real.api, token)).reduce((sum, item) => sum + item.amount, 0);
  expect(charged).toBe(15_000);
  await open(page, "/billing");
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  await expect(page.getByTestId("owner-balance")).toContainText(usd(before - 5000));
});
