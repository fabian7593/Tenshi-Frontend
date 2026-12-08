import { createOwner, subscribe } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { adminToken, sharedPlans } from "./platform";
import { open, signIn } from "./ui";

/** The super admin finds the subscription of a company in the platform console and extends its period. */
test("the super admin sees the subscription of a company and extends its period", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const company = `Ext Co ${real.settings.runId}`;
  const owner = await createOwner(real, company);
  await subscribe(real.api, owner, {
    code: plans.basic.code,
    priceId: plans.basic.priceIds[0] ?? 0,
  });

  const admin = real.settings.superAdmin;
  const token = await adminToken(real);
  await signIn(page, admin.email, admin.password);
  await open(page, "/platform/subscriptions");
  await expect(page.getByRole("heading", { name: "Subscriptions", level: 1 })).toBeVisible();
  await page.getByRole("searchbox").fill(company);
  await expect(page).toHaveURL(/q=/);
  const row = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: company, exact: true }) });
  await expect(row).toContainText(plans.basic.name);
  await expect(row).toContainText("Active");

  // Extend the end: a day in the past is refused by the form, a day far ahead is saved
  await page.getByRole("button", { name: `Actions for ${company}` }).click();
  await page.getByRole("menuitem", { name: "Extend the end" }).click();
  const dialog = page.getByRole("dialog");
  const day = new Date(Date.now() + 90 * 86_400_000).toISOString().slice(0, 10);
  await dialog
    .getByLabel("Last day")
    .fill(new Date(Date.now() - 2 * 86_400_000).toISOString().slice(0, 10));
  await expect(dialog.getByText("The day must be in the future.")).toBeVisible();
  await dialog.getByLabel("Last day").fill(day);
  await dialog.getByRole("button", { name: "Save the day" }).click();
  await expect(page.getByText("End date saved.", { exact: true })).toBeVisible();

  // The backend has the new day, and its answer fits the contract
  const list = await real.api.checked(`/subscriptions?organization_id=${owner.orgId}`, {
    token,
    contractPath: "/subscriptions",
  });
  const end = String(dig(list.body, "data", 0, "current_period_end"));
  expect(end.slice(0, 10)).toBe(day);
});
