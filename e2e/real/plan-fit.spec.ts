import { createAccount, createOwner, subscribe } from "./accounts";
import { dig } from "./api";
import { TEST_PASSWORD, expect, test } from "./fixtures";
import {
  charges,
  enter,
  expectPaid,
  givePlan,
  joinCompany,
  payWithCard,
  planCard,
  sessionIn,
  usd,
} from "./journey";
import { archivePlan, createPlan } from "./platform";
import { endPeriod, waitForStatus, withJob } from "./time";
import { open, refreshPrices, signIn } from "./ui";

/**
 * What fits in a plan. Moving down to a plan where the company does not fit is refused, and the screen says what is over.
 * Leaving is never refused: what does not fit is paused, nothing is deleted, and it comes back when the plan grows.
 */

test("moving down to a plan where two people do not fit is refused, and canceling is not", async ({
  page,
  real,
}) => {
  const roomy = await createPlan(real, {
    label: "roomy",
    prices: [{ amount: 3000, interval: "month" }],
    limits: { members: 5 },
  });
  const tight = await createPlan(real, {
    label: "tight",
    prices: [{ amount: 1000, interval: "month" }],
    limits: { members: 1 },
  });
  const owner = await createOwner(real, "Fit Co");
  await subscribe(real.api, owner, { code: roomy.code, priceId: roomy.priceIds[0] ?? 0 });
  const guest = await createAccount(real, { firstName: "Gus" });
  await joinCompany(real, owner, guest);

  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, "/billing/plans");
  const card = planCard(page, tight.code);
  await expect(card.getByTestId("plan-over")).toContainText(
    `You have 2 people and ${tight.name} allows 1.`,
  );
  await expect(card.getByTestId("move-blocked")).toBeDisabled();

  // The backend refuses the same, whoever asks
  const token = await sessionIn(real.api, owner.email, owner.orgId);
  const refused = await real.api.call("/me/subscription/change", {
    method: "POST",
    token,
    body: { price_id: tight.priceIds[0] },
  });
  expect(refused.status).toBe(409);
  expect(dig(refused.body, "data", "reason")).toBe("plan_over_limit");

  // Leaving is always possible
  await open(page, "/billing");
  await page.getByRole("button", { name: "Cancel subscription" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: "Cancel subscription" }).click();
  const state = page.getByTestId("subscription-state");
  await expect(state).toHaveAttribute("data-state", "ending");
  await page.getByRole("button", { name: "Resume subscription" }).click();
  await expect(state).toHaveAttribute("data-state", "active");

  // With one person less it fits: the change waits for the end of the period and charges nothing
  await open(page, "/org/members");
  const row = page.getByRole("row", { name: new RegExp(guest) }).first();
  await row.getByRole("button", { name: /^Actions for/ }).click();
  await page.getByRole("menuitem", { name: "Remove from company" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Remove", exact: true }).click();
  await expect(page.getByRole("row", { name: new RegExp(guest) })).toHaveCount(0);
  await open(page, "/billing/plans");
  await card.getByRole("button", { name: `Change to ${tight.name}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Confirm change" }).click();
  await expect(page.getByText(/^The change is set for/)).toBeVisible();
  await expectPaid(real.api, token, [3000]);
  await archivePlan(real, roomy);
  await archivePlan(real, tight);
});

test("an agency that leaves its plan has its client paused, and it comes back when it pays again", async ({
  page,
  real,
}) => {
  test.setTimeout(withJob(1));
  const PRICE = 4900;
  const plan = await createPlan(real, {
    label: "spaces",
    prices: [{ amount: PRICE, interval: "month" }],
    limits: { client_workspaces: 2 },
  });
  const owner = await createOwner(real, "Pausing Agency");
  await subscribe(real.api, owner, { code: plan.code, priceId: plan.priceIds[0] ?? 0 });
  const made = await real.api.call("/organization/clients", {
    method: "POST",
    token: await sessionIn(real.api, owner.email, owner.orgId),
    body: { name: "Paused Client" },
  });
  expect(made.status).toBe(200);

  // The dialog says it before leaving
  await signIn(page, owner.email, owner.password);
  await open(page, "/billing");
  await page.getByRole("button", { name: "Cancel subscription" }).click();
  const dialog = page.getByRole("dialog");
  const preview = dialog.getByTestId("pause-preview");
  await expect(preview).toContainText("1 client workspace will be paused.");
  await expect(preview).toContainText("Nothing is deleted");
  await dialog.getByRole("button", { name: "Cancel subscription" }).click();
  await expect(page.getByTestId("subscription-state")).toHaveAttribute("data-state", "ending");
  await open(page, "/org/clients");
  await expect(page.getByTestId("client-paused")).toHaveCount(0);

  // The last paid day comes: the client is there, paused
  await endPeriod(real, owner.orgId);
  await waitForStatus(real, owner.orgId, null);
  await open(page, "/org/clients");
  await expect(page.getByRole("link", { name: "Paused Client" }).first()).toBeVisible();
  await expect(page.getByTestId("client-paused").first()).toBeVisible();
  expect(await charges(real.api, await sessionIn(real.api, owner.email, owner.orgId))).toHaveLength(
    1,
  );

  // It buys the plan again and the client is back without doing anything else
  await refreshPrices(page);
  await open(page, "/billing/plans");
  await planCard(page, plan.code).getByTestId("buy-plan").click();
  await expect(page.getByTestId("checkout-total")).toContainText(usd(PRICE));
  await payWithCard(page);
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");
  await open(page, "/org/clients");
  await expect(page.getByRole("link", { name: "Paused Client" }).first()).toBeVisible();
  await expect(page.getByTestId("client-paused")).toHaveCount(0);
  const token = await sessionIn(real.api, owner.email, owner.orgId);
  await expectPaid(real.api, token, [PRICE, PRICE]);
  await archivePlan(real, plan);
});

test("a smaller plan pauses the person who does not fit, and a bigger one brings them back", async ({
  page,
  real,
}) => {
  const small = await createPlan(real, {
    label: "one",
    prices: [{ amount: 1000, interval: "month" }],
    limits: { members: 1 },
  });
  const big = await createPlan(real, {
    label: "many",
    prices: [{ amount: 3000, interval: "month" }],
    limits: { members: 5 },
  });
  const owner = await createOwner(real, "Shrinking Co");
  const guest = await createAccount(real, { firstName: "Gus" });
  await joinCompany(real, owner, guest);

  // The platform decides the plan of a gift, so it is never refused: who does not fit is paused
  await givePlan(real, owner.orgId, small);
  await signIn(page, owner.email, owner.password);
  await open(page, "/org/members");
  const row = page.getByRole("row", { name: new RegExp(guest) }).first();
  await expect(row.getByTestId("paused-by-plan")).toBeVisible();
  const person = async () => (await real.api.signIn(guest, TEST_PASSWORD)).access;
  expect(await enter(real.api, await person(), owner.orgId)).toBeNull();

  // The company buys the bigger one
  await refreshPrices(page);
  await open(page, "/billing/plans");
  await planCard(page, big.code).getByTestId("buy-plan").click();
  await payWithCard(page);
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");
  await open(page, "/org/members");
  await expect(row).toBeVisible();
  await expect(row.getByTestId("paused-by-plan")).toHaveCount(0);
  expect(await enter(real.api, await person(), owner.orgId)).not.toBeNull();
  await archivePlan(real, small);
  await archivePlan(real, big);
});
