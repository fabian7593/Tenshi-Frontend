import type { Page } from "@playwright/test";
import { createOwner, sessionInCompany, type Owner } from "./accounts";
import { dig, type Backend } from "./api";
import { expect, test } from "./fixtures";
import { archivePlan, createPlan } from "./platform";
import { open, refreshPrices, signIn } from "./ui";

/**
 * A plan paid per person, against the real backend: the company buys three seats, moves up to five (only the two new ones
 * are charged, for the time that is left), asks for four from the next period and undoes it. What the screens say is what
 * the backend has after each step.
 */
const PER_PERSON = 700;

async function seats(api: Backend, owner: Owner): Promise<unknown> {
  const token = await sessionInCompany(api, owner.email, owner.password);
  const answer = await api.checked("/me/subscription", { token });
  return dig(answer.body, "data", "seats", "quantity");
}

async function pay(page: Page): Promise<void> {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name: "Card that works" }).click();
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");
}

test("a company buys three seats, adds two, and lowers one for the next period and back", async ({
  page,
  real,
}) => {
  const plan = await createPlan(real, {
    label: "seats",
    prices: [{ amount: PER_PERSON, interval: "month", perSeat: true }],
  });
  const owner = await createOwner(real, "Seats Co");
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);

  // Three people, chosen with the control of the card
  await open(page, "/billing/plans");
  const card = page.locator(`[data-testid="choose-card"][data-plan="${plan.code}"]`);
  const more = card.getByRole("button", { name: "One person more" });
  await more.click();
  await more.click();
  await expect(card.getByTestId("seat-total")).toHaveText("3 people · $21 per month");
  await card.getByTestId("buy-plan").click();
  await expect(page.getByTestId("checkout-seats")).toHaveText("3 seats × $7");
  await expect(page.getByTestId("checkout-total")).toContainText("$21");
  await pay(page);
  expect(await seats(real.api, owner)).toBe(3);

  // Two more, now: the dialog says what the backend quotes, and the date does not move
  await open(page, "/billing");
  await expect(page.getByTestId("seats-used")).toHaveText("1 of 3 in use");
  await page.getByTestId("seats-change").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "One person more" }).click();
  await dialog.getByRole("button", { name: "One person more" }).click();
  await expect(page.getByTestId("seats-quote")).toContainText("for 2 more seats");
  await expect(page.getByTestId("seats-quote")).toContainText("$35 per month");
  await page.getByTestId("seats-pay").click();
  await expect(page).toHaveURL(/kind=seats&seats=5/);
  await pay(page);
  expect(await seats(real.api, owner)).toBe(5);
  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const paid = dig((await real.api.checked("/me/payments", { token })).body, "data");
  const amounts = (Array.isArray(paid) ? (paid as Record<string, unknown>[]) : []).map((item) =>
    Number(item.amount),
  );
  expect(amounts).toHaveLength(2);
  expect(amounts).toContain(3 * PER_PERSON);
  // The two new seats, for what is left of a period that just began: never more than their whole price
  const added = amounts.find((amount) => amount !== 3 * PER_PERSON) ?? 0;
  expect(added).toBeGreaterThan(0);
  expect(added).toBeLessThanOrEqual(2 * PER_PERSON);

  // One less, from the next period: nothing changes today, and it can be undone
  await open(page, "/billing");
  await page.getByTestId("seats-change").click();
  await dialog.getByRole("button", { name: "One person less" }).click();
  await expect(page.getByTestId("seats-quote")).toContainText("Nothing changes today.");
  await page.getByTestId("seats-confirm").click();
  const notice = page.getByTestId("subscription-scheduled");
  await expect(notice).toContainText("you will have 4 seats");
  expect(await seats(real.api, owner)).toBe(5);
  await notice.getByRole("button", { name: "Undo" }).click();
  await expect(notice).toHaveCount(0);
  await expect(page.getByTestId("seats-used")).toHaveText("1 of 5 in use");

  await archivePlan(real, plan);
});
