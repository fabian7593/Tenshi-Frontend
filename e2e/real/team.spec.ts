import { createAccount, createOwner, subscribe } from "./accounts";
import { TEST_PASSWORD, expect, test } from "./fixtures";
import { sharedPlans } from "./platform";
import { open, otherDevice, refreshPrices, signIn } from "./ui";

/**
 * The owner invites a second person by email. The person opens the link of the email, joins as a member and sees the plan
 * of the company, in read-only mode: a member without the right of the billing cannot pay or cancel.
 */
test("an invited person joins from the link of the email and sees the plan in read-only mode", async ({
  page,
  browser,
  real,
  guard,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Team Co");
  await subscribe(real.api, owner, {
    code: plans.basic.code,
    priceId: plans.basic.priceIds[0] ?? 0,
  });
  // The person already has an account (the invitation email is for an address that signs in)
  const guest = await createAccount(real, { firstName: "Gus" });

  await signIn(page, owner.email, owner.password);
  await open(page, "/org/invitations");
  await page.getByLabel("Email", { exact: true }).fill(guest);
  const before = real.emailsBefore(guest);
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByRole("row", { name: new RegExp(guest) }).first()).toContainText("Pending");

  // The link of the email
  const link = await real.linkFor(guest, /\/accept-invitation\//, before);
  const second = await otherDevice(browser, real.settings.webOrigin);
  guard.watch(second.context());
  await signIn(second, guest, TEST_PASSWORD);
  await expect(second).toHaveURL(/\/welcome$/);
  await second.goto(link);
  await expect(second).toHaveURL(/\/welcome$/);
  await second.getByRole("button", { name: /Join Team Co/ }).click();
  await expect(second).toHaveURL(/\/app$/);

  // As a member: the plan is there, with no way to pay, change or cancel
  await refreshPrices(second);
  await open(second, "/billing");
  await expect(second.getByTestId("subscription-state")).toHaveAttribute("data-state", "active");
  await expect(second.getByTestId("subscription-read-only")).toContainText("Ask the owner");
  await expect(second.getByRole("button", { name: "Cancel subscription" })).toHaveCount(0);
  await expect(second.getByRole("link", { name: "Change plan" })).toHaveCount(0);
  await open(second, "/billing/plans");
  await expect(second.getByTestId("choose-read-only")).toBeVisible();
  await expect(second.getByRole("button", { name: /Change to|Start free trial/ })).toHaveCount(0);

  // The owner sees the person among the members
  await open(page, "/org/members");
  await expect(page.getByRole("row", { name: new RegExp(guest) }).first()).toBeVisible();
  await second.context().close();
});
