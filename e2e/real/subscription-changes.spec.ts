import type { Page } from "@playwright/test";
import { createOwner, sessionInCompany, subscribe, type Owner } from "./accounts";
import { dig, type Backend } from "./api";
import { expect, test } from "./fixtures";
import { sharedPlans, type SharedPlans } from "./platform";
import { open, refreshPrices, signIn } from "./ui";

/**
 * One company, one subscription, moved through its life from the screens: it moves up and is charged the difference once
 * (a reload or a step back does not charge again), it is canceled and resumed, and a move down is scheduled and undone.
 */
test.describe.configure({ mode: "serial" });

const state: { owner: Owner | null; plans: SharedPlans | null } = { owner: null, plans: null };

const card = (page: Page, code: string) =>
  page.locator(`[data-testid="choose-card"][data-plan="${code}"]`);

/** The payments of the company as the backend lists them: what was charged, in order. */
async function payments(
  api: Backend,
  owner: Owner,
): Promise<{ amount: number; status: string; purpose: string }[]> {
  const token = await sessionInCompany(api, owner.email, owner.password);
  const answer = await api.checked("/me/payments", { token });
  const rows = dig(answer.body, "data");
  const list = Array.isArray(rows) ? (rows as Record<string, unknown>[]) : [];
  return list
    .map((row) => ({
      amount: Number(row.amount),
      status: String(row.status),
      purpose: String(row.purpose),
    }))
    .reverse();
}

test("a company on a monthly plan moves up: the difference is charged once, and a reload or a step back does not charge again", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Climb Co");
  await subscribe(real.api, owner, {
    code: plans.basic.code,
    priceId: plans.basic.priceIds[0] ?? 0,
  });
  state.owner = owner;
  state.plans = plans;

  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, "/billing/plans");
  await expect(card(page, plans.basic.code)).toHaveAttribute("data-offer", "current");
  await card(page, plans.top.code)
    .getByRole("button", { name: `Change to ${plans.top.name}` })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("You move up now");
  await expect(dialog.getByTestId("change-quote")).toContainText("Charged now");
  await dialog.getByTestId("change-pay").click();
  await expect(page).toHaveURL(/\/billing\/checkout\?kind=change/);
  await expect(page.getByTestId("checkout-order")).toContainText(
    "Credit for the time you did not use",
  );

  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name: "Card that works" }).click();
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");

  // Two payments in all: the purchase and the difference, which is less than the whole new price
  const after = await payments(real.api, owner);
  expect(after.map((item) => item.status)).toEqual(["succeeded", "succeeded"]);
  const difference = after[1]?.amount ?? 0;
  expect(difference).toBeGreaterThan(0);
  expect(difference).toBeLessThan(5000);

  // A reload, a step back and the same address again: nothing more is charged
  await page.reload();
  await page.goBack();
  await page.waitForLoadState("networkidle");
  // The checkout of a change to the plan the company already has sends it back to the plans. The redirect of the server
  // component comes as a client navigation when the page already started streaming, and the browser reports that as the
  // first navigation being interrupted: only that error is expected, and the test then waits for the address
  await page
    .goto(`/billing/checkout?kind=change&price=${plans.top.priceIds[0] ?? 0}`, {
      waitUntil: "commit",
    })
    .catch((error: unknown) => {
      if (!String(error).includes("interrupted by another navigation")) throw error;
    });
  await expect(page).toHaveURL(/\/billing\/plans/);
  expect((await payments(real.api, owner)).length).toBe(2);

  await open(page, "/billing");
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  await expect(page.getByText(plans.top.name).first()).toBeVisible();
  await real.api.checkCore(await sessionInCompany(real.api, owner.email, owner.password));
});

test("a subscription is canceled with a reason, keeps its access until the end, and is resumed", async ({
  page,
  real,
}) => {
  const { owner } = state;
  if (owner === null) throw new Error("The company of the first test is missing");
  await signIn(page, owner.email, owner.password);
  await open(page, "/billing");
  await page.getByRole("button", { name: "Cancel subscription" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("You keep your access until");
  await dialog.getByRole("combobox", { name: /Why are you leaving/ }).click();
  await page.getByRole("option", { name: "It is too expensive" }).click();
  await dialog.getByRole("button", { name: "Cancel subscription" }).click();
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "ending");
  await expect(page.getByTestId("subscription-notice")).toContainText("Your subscription ends on");

  // The backend says the same, and the answer fits the contract
  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const mine = await real.api.checked("/me/subscription", { token });
  expect(dig(mine.body, "data", "subscription", "cancel_at_period_end")).toBe(true);

  await page.getByRole("button", { name: "Resume subscription" }).click();
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  await expect(page.getByTestId("subscription-notice")).toHaveCount(0);
  const resumed = await real.api.checked("/me/subscription", { token });
  expect(dig(resumed.body, "data", "subscription", "cancel_at_period_end")).toBe(false);
});

test("a move down waits for the end of the period, charges nothing, and is undone", async ({
  page,
  real,
}) => {
  const { owner, plans } = state;
  if (owner === null || plans === null) throw new Error("The company of the first test is missing");
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, "/billing/plans");
  await expect(card(page, plans.top.code)).toHaveAttribute("data-offer", "current");
  await card(page, plans.basic.code)
    .getByRole("button", { name: `Change to ${plans.basic.name}` })
    .click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("You move down at the end of the period you already paid");
  await expect(dialog.getByTestId("change-quote")).toContainText("Nothing is charged");
  await dialog.getByRole("button", { name: "Confirm change" }).click();
  await expect(page.getByText(/^The change is set for/)).toBeVisible();

  await open(page, "/billing");
  const scheduled = page.getByTestId("subscription-scheduled");
  await expect(scheduled).toContainText(`Changes to ${plans.basic.name} on`);
  expect((await payments(real.api, owner)).length).toBe(2);
  await scheduled.getByRole("button", { name: "Undo the change" }).click();
  await expect(page.getByText("The change of plan was undone.", { exact: true })).toBeVisible();
  await expect(page.getByTestId("subscription-scheduled")).toHaveCount(0);
});
