import type { Page } from "@playwright/test";
import { createOwner, type Owner } from "./accounts";
import { dig } from "./api";
import { expect, test, type Real } from "./fixtures";
import {
  charges,
  expectPaid,
  incomeOf,
  payWithCard,
  planCard,
  sessionIn,
  tail,
  usd,
} from "./journey";
import { archivePlan, createPlan, type PlanFixture } from "./platform";
import { endPeriod, subscriptionOf, waitForStatus, withJob } from "./time";
import { open, otherDevice, refreshPrices, signIn } from "./ui";

/**
 * A plan the platform gives for free: nothing is charged, it never counts as income, the company sees it as a gift and
 * buying a plan puts an end to it. One gift has no end and the other one ends on a day.
 */
const PRICE = 2900;

const aPlan = (real: Real, label: string): Promise<PlanFixture> =>
  createPlan(real, { label, prices: [{ amount: PRICE, interval: "month" }] });

/** The super admin opens the company and gives it a plan from its card. */
async function give(page: Page, owner: Owner, plan: PlanFixture, lastDay?: string): Promise<void> {
  await open(page, `/platform/organizations/${owner.orgId}`);
  const card = page.getByTestId("company-plan-card");
  await card.getByRole("button", { name: "Give a plan" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("combobox", { name: "Plan" }).click();
  await page.getByRole("option", { name: new RegExp(plan.name) }).click();
  if (lastDay !== undefined) {
    await dialog.getByRole("radio", { name: /Until a date/ }).click();
    await dialog.getByLabel("Last day").fill(lastDay);
  }
  await expect(page.getByTestId("gift-note")).toContainText("Nothing is charged.");
  await dialog.getByRole("button", { name: "Give plan" }).click();
  await expect(page.getByText("Plan given.", { exact: true })).toBeVisible();
  await expect(card).toContainText(plan.name);
  await expect(card.getByTestId("complimentary-badge")).toHaveText("Complimentary");
}

test("a gift with no end is not income, and buying a plan ends it", async ({
  page,
  browser,
  real,
  guard,
}) => {
  const gift = await aPlan(real, "gift");
  const bought = await aPlan(real, "bought");
  const owner = await createOwner(real, `Gift Co ${tail()}`);
  const admin = real.settings.superAdmin;
  await signIn(page, admin.email, admin.password);
  await give(page, owner, gift);
  await expect(page.getByTestId("company-plan-card")).toContainText("No end date");
  expect(await incomeOf(real, gift)).toEqual({ subscribers: 0, mrr: 0 });

  // The company: a gift with no date, no next charge and nothing to cancel
  const second = await otherDevice(browser, real.settings.webOrigin);
  guard.watch(second.context());
  await signIn(second, owner.email, owner.password);
  await open(second, "/billing");
  await expect(second.getByTestId("subscription-gift")).toContainText(
    `You have the ${gift.name} plan for free, a gift from the platform.`,
  );
  await expect(second.getByTestId("subscription-gift-end")).toHaveText("It has no end date.");
  await expect(second.getByTestId("subscription-next-charge")).toHaveCount(0);
  await expect(second.getByRole("button", { name: "Cancel subscription" })).toHaveCount(0);
  const token = await sessionIn(real.api, owner.email, owner.orgId);
  expect(await charges(real.api, token)).toEqual([]);

  // It buys another plan: the screen says before paying that the gift ends
  await refreshPrices(second);
  await open(second, "/billing/plans");
  await expect(second.getByTestId("choose-gift")).toContainText(gift.name);
  await planCard(second, bought.code).getByTestId("buy-plan").click();
  await expect(second.getByTestId("checkout-gift-note")).toContainText("replaces the free one");
  await expect(second.getByTestId("checkout-total")).toContainText(usd(PRICE));
  await payWithCard(second);
  await expect(second.getByTestId("checkout-success")).toContainText("Payment confirmed");

  // A reload and a step back charge nothing more
  await second.reload();
  await second.goBack();
  await second.waitForLoadState("networkidle");
  await open(second, "/billing");
  await expect(second.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  await expect(second.getByTestId("subscription-gift")).toHaveCount(0);
  await expect(second.getByText(bought.name).first()).toBeVisible();
  await expectPaid(real.api, token, [PRICE]);

  // Only what is paid is income
  expect(await incomeOf(real, gift)).toEqual({ subscribers: 0, mrr: 0 });
  expect(await incomeOf(real, bought)).toEqual({ subscribers: 1, mrr: PRICE });
  const mine = await real.api.checked("/me/subscription", { token });
  expect(dig(mine.body, "data", "complimentary")).toBe(false);
  await second.context().close();
  await archivePlan(real, gift);
  await archivePlan(real, bought);
});

test("a gift until a day says the day, and after it the company is on the free plan with nothing charged", async ({
  page,
  browser,
  real,
  guard,
}) => {
  test.setTimeout(withJob(1));
  const gift = await aPlan(real, "until");
  const owner = await createOwner(real, `Until Co ${tail()}`);
  const lastDay = new Date(Date.now() + 20 * 86_400_000).toISOString().slice(0, 10);
  const admin = real.settings.superAdmin;
  await signIn(page, admin.email, admin.password);
  await give(page, owner, gift, lastDay);
  const given = await subscriptionOf(real, owner.orgId);
  expect(given?.complimentary).toBe(true);
  expect(String(given?.ends_at).slice(0, 10)).toBe(lastDay);

  const second = await otherDevice(browser, real.settings.webOrigin);
  guard.watch(second.context());
  await signIn(second, owner.email, owner.password);
  await open(second, "/billing");
  const year = lastDay.slice(0, 4);
  await expect(second.getByTestId("subscription-gift-end")).toHaveText(
    new RegExp(`^It lasts until \\w+ \\d{1,2}, ${year}\\.$`),
  );

  // The day comes
  await endPeriod(real, owner.orgId);
  await waitForStatus(real, owner.orgId, null);
  await open(second, "/billing");
  await expect(second.getByTestId("subscription-gift")).toHaveCount(0);
  await expect(second.getByTestId("subscription-free")).toBeVisible();
  const token = await sessionIn(real.api, owner.email, owner.orgId);
  expect(await charges(real.api, token)).toEqual([]);
  expect(await incomeOf(real, gift)).toEqual({ subscribers: 0, mrr: 0 });
  await second.context().close();
  await archivePlan(real, gift);
});
