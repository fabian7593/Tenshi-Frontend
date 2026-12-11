import type { Page } from "@playwright/test";
import { createAccount, createOwner, subscribe, type Owner } from "./accounts";
import { dig } from "./api";
import { TEST_PASSWORD, expect, test, type Real } from "./fixtures";
import { chargesOfPayer, enter, joinCompany, paid, sessionIn, tail } from "./journey";
import { adminToken, archivePlan, createPlan, sharedPlans } from "./platform";
import { endPeriod, subscriptionOf, waitForRenewal, waitForStatus, withJob } from "./time";
import { open, otherDevice, signIn, submitSignIn } from "./ui";

/**
 * What the platform does with a company: it enters as support with a reason that the owner reads and the audit keeps, and
 * it suspends it. And what the owner does: closing it. In both cases the charges stop.
 */

/** How many times the audit has an action about a company. */
async function audited(real: Real, orgId: string, action: string): Promise<number> {
  const answer = await real.api.call(
    `/audit?action=${action}&entity=Organization&entity_id=${orgId}`,
    { token: await adminToken(real) },
  );
  const rows = dig(answer.body, "data");
  return Array.isArray(rows) ? rows.length : 0;
}

/** A company with a paid plan and a second person in it. */
async function companyOfTwo(real: Real, name: string): Promise<{ owner: Owner; guest: string }> {
  const { basic } = await sharedPlans(real);
  const owner = await createOwner(real, name);
  await subscribe(real.api, owner, { code: basic.code, priceId: basic.priceIds[0] ?? 0 });
  const guest = await createAccount(real, { firstName: "Gus" });
  await joinCompany(real, owner, guest);
  return { owner, guest };
}

const asAdmin = (page: Page, real: Real): Promise<void> =>
  signIn(page, real.settings.superAdmin.email, real.settings.superAdmin.password);

test("support enters a company with a reason, changes nothing, and the owner and the audit know", async ({
  page,
  browser,
  real,
  guard,
}) => {
  const owner = await createOwner(real, `Helped Co ${tail()}`);
  const reason = `Ticket ${tail()}: the invitations do not arrive`;
  await asAdmin(page, real);
  await open(page, `/platform/organizations/${owner.orgId}`);
  await page.getByRole("button", { name: "Enter as support" }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("View only");
  await dialog.getByRole("textbox").fill(reason);
  await dialog.getByRole("button", { name: "Enter company" }).click();
  await expect(page).toHaveURL(/\/org\/members$/);
  const banner = page.getByTestId("support-banner").first();
  await expect(banner).toContainText(`You are in ${owner.companyName} as support`);
  await expect(banner).toContainText(reason);
  await open(page, "/org/invitations");
  await expect(page.getByRole("button", { name: "Send invitation" })).toBeDisabled();
  await page.getByRole("button", { name: "Leave support" }).first().click();
  await expect(page).toHaveURL(/\/platform\/organizations/);
  await expect(page.getByTestId("support-banner")).toHaveCount(0);

  const second = await otherDevice(browser, real.settings.webOrigin);
  guard.watch(second.context());
  await signIn(second, owner.email, owner.password);
  await open(second, "/org/settings");
  const visit = second.getByTestId("support-visit").first();
  await expect(visit).toContainText(reason);
  await expect(visit).toContainText("View only");
  await second.context().close();
  await expect.poll(() => audited(real, owner.orgId, "organization.support_started")).toBe(1);
  await expect.poll(() => audited(real, owner.orgId, "organization.support_ended")).toBe(1);
});

test("a suspended company lets nobody in and is not charged, and it works again when it is reactivated", async ({
  page,
  browser,
  real,
  guard,
}) => {
  test.setTimeout(withJob(1));
  const { owner, guest } = await companyOfTwo(real, `Stopped Co ${tail()}`);
  const { basic } = await sharedPlans(real);
  const reason = "The last invoice is in dispute";
  const inside = await otherDevice(browser, real.settings.webOrigin);
  guard.watch(inside.context());
  await signIn(inside, owner.email, owner.password);
  await open(inside, "/org/members");

  await asAdmin(page, real);
  await open(page, `/platform/organizations/${owner.orgId}`);
  await page.getByRole("button", { name: "Suspend", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("textbox").fill(reason);
  await dialog.getByRole("button", { name: "Suspend company" }).click();
  await expect(page.getByTestId("suspended-alert")).toContainText(reason);

  // The owner was inside: the session ends. Signing in again says why
  await inside.goto("/org/members");
  await expect(inside).toHaveURL(/\/sign-in/);
  await submitSignIn(inside, owner.email, owner.password);
  await expect(inside).toHaveURL(/\/welcome$/);
  const notice = inside.getByTestId("welcome-suspended");
  await expect(notice).toContainText(`${owner.companyName} is suspended`);
  await expect(notice).toContainText(reason);
  // The team knows that it is suspended, not why
  await inside.context().clearCookies();
  await signIn(inside, guest, TEST_PASSWORD);
  await expect(notice).toContainText(`${owner.companyName} is suspended`);
  await expect(notice).not.toContainText(reason);

  // The period of both companies ends: the job charges the other one and leaves this one alone
  const other = await createOwner(real, `Going Co ${tail()}`);
  await subscribe(real.api, other, { code: basic.code, priceId: basic.priceIds[0] ?? 0 });
  await endPeriod(real, owner.orgId);
  await endPeriod(real, other.orgId);
  await waitForRenewal(real, other.orgId);
  expect(paid(await chargesOfPayer(real, other.userId))).toHaveLength(2);
  expect(await chargesOfPayer(real, owner.userId)).toHaveLength(1);

  await page.getByRole("button", { name: "Reactivate" }).click();
  await dialog.getByRole("button", { name: "Reactivate" }).click();
  await expect(page.getByTestId("suspended-alert")).toHaveCount(0);
  const { access } = await real.api.signIn(owner.email, owner.password);
  expect(await enter(real.api, access, owner.orgId)).not.toBeNull();
  expect(await audited(real, owner.orgId, "organization.suspended")).toBe(1);
  await inside.context().close();
});

test("the owner closes the company: everybody sees the day, only the owner can undo it, and the charges stop", async ({
  page,
  browser,
  real,
  guard,
}) => {
  test.setTimeout(withJob(1));
  const plan = await createPlan(real, {
    label: "closing",
    prices: [{ amount: 1800, interval: "month" }],
  });
  const name = `Closing Co ${tail()}`;
  const owner = await createOwner(real, name);
  await subscribe(real.api, owner, { code: plan.code, priceId: plan.priceIds[0] ?? 0 });
  const guest = await createAccount(real, { firstName: "Gus" });
  await joinCompany(real, owner, guest);

  await signIn(page, owner.email, owner.password);
  const close = async () => {
    await open(page, "/org/settings");
    await expect(page.getByTestId("close-effects")).toContainText("Charges stop today");
    await page.getByLabel(`Type ${name} to confirm`).fill(name);
    await page.getByRole("button", { name: /^Schedule closing for/ }).click();
    await expect(page.getByTestId("close-scheduled")).toContainText("Closing scheduled");
  };
  await close();
  const banner = page.getByTestId("closing-banner");
  await open(page, "/app");
  await expect(banner).toContainText(`${name} closes on`);
  await expect(banner).toContainText("Charges stopped.");

  const second = await otherDevice(browser, real.settings.webOrigin);
  guard.watch(second.context());
  await signIn(second, guest, TEST_PASSWORD);
  await open(second, "/app");
  await expect(second.getByTestId("closing-banner")).toContainText(`${name} closes on`);
  await expect(second.getByRole("button", { name: "Undo closing" })).toHaveCount(0);
  await second.context().close();

  // Undone and asked again: what counts is the last decision
  await banner.getByRole("button", { name: "Undo closing" }).click();
  await expect(banner).toHaveCount(0);
  await close();
  expect((await subscriptionOf(real, owner.orgId))?.cancel_at_period_end).toBe(true);

  // The last paid day: the plan ends and the saved card is not charged
  await endPeriod(real, owner.orgId);
  await waitForStatus(real, owner.orgId, null);
  expect(await chargesOfPayer(real, owner.userId)).toHaveLength(1);
  const token = await sessionIn(real.api, owner.email, owner.orgId);
  const mine = await real.api.checked("/me/subscription", { token });
  expect(dig(mine.body, "data", "subscription")).toBeNull();
  expect(await audited(real, owner.orgId, "organization.closing_scheduled")).toBe(2);
  await archivePlan(real, plan);
});
