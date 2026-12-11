import { createOwner, subscribe } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { sessionIn, tail, usd } from "./journey";
import { archivePlan, createPlan } from "./platform";
import { open, signIn } from "./ui";

/**
 * Who paid and who is who, as the super admin sees it: a payment names the company and the person who paid it, and the
 * client of an agency shows the plan of the agency and who covers it, never a plan of its own.
 */
test("the platform sees who paid, and the client of an agency shows the plan of the agency", async ({
  page,
  real,
}) => {
  const PRICE = 8700;
  const plan = await createPlan(real, {
    label: "payer",
    prices: [{ amount: PRICE, interval: "month" }],
    limits: { client_workspaces: 2 },
  });
  const end = tail();
  const agency = await createOwner(real, `Payer Agency ${end}`);
  await subscribe(real.api, agency, { code: plan.code, priceId: plan.priceIds[0] ?? 0 });
  const token = await sessionIn(real.api, agency.email, agency.orgId);
  const client = `Covered Client ${end}`;
  const made = await real.api.call("/organization/clients", {
    method: "POST",
    token,
    body: { name: client },
  });
  const clientId = String(dig(made.body, "data", "id"));
  expect(made.status).toBe(200);
  const mine = await real.api.checked("/me/payments", { token });
  const reference = String(dig(mine.body, "data", 0, "reference"));

  const admin = real.settings.superAdmin;
  await signIn(page, admin.email, admin.password);
  await open(page, "/platform/payments");
  await page.getByRole("searchbox").fill(reference);
  await expect(page).toHaveURL(/q=/);
  const payment = page
    .getByRole("row")
    .filter({ has: page.getByRole("link", { name: agency.companyName, exact: true }) });
  await expect(payment).toHaveCount(1);
  await expect(payment).toContainText(agency.email);
  await expect(payment).toContainText(usd(PRICE));

  // The companies: the agency with its plan, and its client with the same one and who covers it
  const companies = async (text: string) => {
    await open(page, "/platform/organizations");
    await page.getByRole("searchbox").fill(text);
    await expect(page).toHaveURL(/q=/);
    return page
      .getByRole("row")
      .filter({ has: page.getByRole("link", { name: text, exact: true }) });
  };
  const covered = await companies(client);
  await expect(covered).toContainText(plan.name);
  await expect(covered).toContainText(`Covered by ${agency.companyName}`);
  await expect(covered).toContainText("Client");
  const payer = await companies(agency.companyName);
  await expect(payer).toContainText(plan.name);
  await expect(payer).toContainText(agency.email);
  await expect(payer).not.toContainText("Covered by");

  await open(page, `/platform/organizations/${clientId}`);
  await expect(page.getByTestId("company-plan-card")).toContainText(
    `Its agency, ${agency.companyName}, pays for it`,
  );
  await archivePlan(real, plan);
});
