import type { Page } from "@playwright/test";
import { createOwner, sessionInCompany } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { adminToken, sharedPlans } from "./platform";
import { open, refreshPrices, signIn } from "./ui";

/** The payment that is declined and tried again, and the free trial that can be had once. */

const pickCard = async (page: Page, name: string) => {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name }).click();
};

test("a declined card says why, nothing is charged, and trying again with a good card works", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Decline Co");
  const priceId = plans.top.priceIds[0] ?? 0;

  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, `/billing/checkout?kind=buy&plan=${plans.top.code}&price=${priceId}`);
  await expect(page.getByTestId("checkout-total")).toContainText("$50");
  await pickCard(page, "Card that is declined");
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-failed")).toContainText("The card was declined");

  // Nothing was charged and there is no subscription yet
  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const before = await real.api.checked("/me/subscription", { token });
  expect(dig(before.body, "data", "subscription")).toBeNull();

  await pickCard(page, "Card that works");
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");

  const payments = await real.api.checked("/me/payments", { token });
  const rows = (dig(payments.body, "data") ?? []) as { status: string; amount: number }[];
  expect(rows.map((row) => row.status).sort()).toEqual(["failed", "succeeded"]);
  expect(rows.filter((row) => row.status === "succeeded").map((row) => row.amount)).toEqual([5000]);
  const after = await real.api.checked("/me/subscription", { token });
  expect(dig(after.body, "data", "subscription", "status")).toBe("active");
});

test("the free trial with no card starts once, and the second time it says it was used", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Trial Co");
  const monthly = plans.trial.priceIds[0] ?? 0;

  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, "/billing/plans");
  const card = page.locator(`[data-testid="choose-card"][data-plan="${plans.trial.code}"]`);
  await expect(card).toHaveAttribute("data-offer", "startTrial");
  await card.getByRole("button", { name: /Start free trial of 7 days/ }).click();
  await expect(page.getByTestId("trial-started")).toContainText("Your free trial started");
  await open(page, "/billing");
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "trialing");
  await expect(page.getByTestId("subscription-notice")).toContainText("Your free trial ends on");

  // The trial ends (the platform ends the subscription), and the trial does not come back
  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const mine = await real.api.checked("/me/subscription", { token });
  const subscriptionId = dig(mine.body, "data", "subscription", "id");
  expect(dig(mine.body, "data", "subscription", "status")).toBe("trialing");
  const ended = await real.api.call(`/subscriptions/${String(subscriptionId)}`, {
    method: "PUT",
    token: await adminToken(real),
    body: { status: "canceled" },
  });
  expect(ended.status).toBe(200);

  await open(page, "/billing/plans");
  await expect(card).toHaveAttribute("data-offer", "buy");
  await expect(card.getByTestId("trial-used")).toHaveText("You already used your free trial");
  await expect(page.getByRole("button", { name: /Start free trial/ })).toHaveCount(0);

  // The backend says the same when it is asked directly
  const again = await real.api.call("/me/subscription", {
    method: "POST",
    token,
    body: {
      plan_code: plans.trial.code,
      price_id: monthly,
      trial: true,
      provider: "fake",
      flow: "direct",
      payment_method_token: "fake_tok_success",
    },
  });
  expect(again.status).toBe(409);
  expect(dig(again.body, "data", "reason")).toBe("trial_not_available");
  const status = await real.api.checked("/me/subscription", { token });
  expect(dig(status.body, "data", "trial_available")).toBe(false);
});
