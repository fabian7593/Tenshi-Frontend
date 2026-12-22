import { createAccount, createOwner, subscribe } from "./accounts";
import { TEST_PASSWORD, expect, test } from "./fixtures";
import { createPlan, type PlanFixture } from "./platform";
import { open, otherDevice, refreshPrices, signIn } from "./ui";

let plan: PlanFixture | null = null;

/** A plan with the brand features and room for three client spaces: made once for the worker. */
async function agencyPlan(real: Parameters<typeof createPlan>[0]): Promise<PlanFixture> {
  plan ??= await createPlan(real, {
    label: "agency",
    prices: [{ amount: 9900, interval: "month" }],
    features: ["branding", "white_label"],
    limits: { client_workspaces: 3 },
  });
  return plan;
}

/**
 * An agency, a client space, a person of the client and the whole road a hand-over takes: the first client of a company
 * that has none yet, the rule of the team access, entering, inviting the client's person, handing over and the client
 * deciding about the agency.
 */
test("an agency creates a client, enters it, hands it over to an invited person and the client keeps the agency", async ({
  page,
  browser,
  real,
}) => {
  const fixture = await agencyPlan(real);
  const owner = await createOwner(real, "Agency Co");
  await subscribe(real.api, owner, { code: fixture.code, priceId: fixture.priceIds[0] ?? 0 });
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);

  // A company with no client yet is not an agency to the backend: it still reaches Clients and creates the first one
  await open(page, "/org/members");
  await expect(page.getByRole("link", { name: "Clients" }).first()).toBeVisible();
  await open(page, "/org/clients");
  await expect(page.getByText("No clients yet")).toBeVisible();
  await page.getByTestId("new-client").click();
  await page.getByLabel("Client name", { exact: true }).fill("Real Client");
  await page.getByRole("button", { name: "Create client" }).click();
  await expect(page.getByRole("link", { name: "Real Client" }).first()).toBeVisible();
  await expect(page.getByText("Covered by Agency Co").first()).toBeVisible();

  // The first client gives the owner of the agency a rule by itself (backend 2.1p): administrator in all the clients. It
  // is already saved, so there is nothing to save
  await open(page, "/org/team-access");
  const row = page.getByTestId("rule-org_owner");
  await expect(row.getByRole("combobox", { name: /Role in the spaces/ })).toContainText(
    "Administrator",
  );
  await expect(row.getByRole("combobox", { name: /Where/ })).toContainText("All clients");
  await expect(row.getByRole("button", { name: "Save" })).toBeDisabled();

  // Enter the client
  await open(page, "/org/clients");
  await page
    .getByRole("row", { name: /Real Client/ })
    .and(page.locator(":visible"))
    .getByRole("button", { name: /actions/i })
    .click();
  await page.getByRole("menuitem", { name: "Enter" }).click();
  await expect(page.getByTestId("agency-strip")).toContainText(
    "You are in Real Client, of Agency Co",
  );

  // The billing of the client space says the agency pays
  await open(page, "/billing");
  await expect(page.getByText("Covered by Agency Co").first()).toBeVisible();

  // Invite the person of the client; they accept from another device
  const guest = await createAccount(real, { firstName: "Gus" });
  await open(page, "/org/invitations");
  await page.getByLabel("Email", { exact: true }).fill(guest);
  const before = real.emailsBefore(guest);
  await page.getByRole("button", { name: "Send invitation" }).click();
  await expect(page.getByRole("row", { name: new RegExp(guest) }).first()).toContainText("Pending");
  const link = await real.linkFor(guest, /\/accept-invitation\//, before);
  const second = await otherDevice(browser, real.settings.webOrigin);
  await signIn(second, guest, TEST_PASSWORD);
  await expect(second).toHaveURL(/\/welcome$/);
  await second.goto(link);
  await second.getByRole("button", { name: /Join Real Client/ }).click();
  await expect(second).toHaveURL(/\/app$/);
  // The person of the client never sees the agency
  await open(second, "/org/members");
  await expect(second.getByTestId("agency-strip")).toHaveCount(0);
  await expect(second.getByRole("link", { name: "Team access" })).toHaveCount(0);
  // The space wears the brand of the agency (its name in the corner is that brand), but nothing says "of Agency Co"
  await expect(second.getByText(/of Agency Co|Covered by/)).toHaveCount(0);

  // Back to the agency, hand the client over to the person who joined
  await page.getByRole("button", { name: "Back to the agency" }).first().click();
  await expect(page.getByTestId("agency-strip")).toHaveCount(0);
  await open(page, "/org/clients");
  await page.getByRole("link", { name: "Real Client" }).first().click();
  const card = page.getByTestId("transfer-card");
  await card.getByRole("combobox", { name: "New owner" }).click();
  await page.getByRole("option", { name: new RegExp(guest) }).click();
  await card.getByRole("button", { name: "Hand over…" }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel(/^Type .* to confirm$/).fill("Real Client");
  await dialog.getByRole("button", { name: "Hand over" }).click();
  await expect(page.getByText(/Real Client was handed over/).first()).toBeVisible();

  // The client decides: keep the agency as a collaborator
  // The hand-over changes the role of the person, which closes their open session: they sign in again
  await signIn(second, guest, TEST_PASSWORD);
  await open(second, "/org/settings");
  const section = second.getByTestId("agency-section");
  await expect(section).toContainText("Agency Co handed this space over to you");
  await section.getByRole("button", { name: "Keep agency" }).click();
  await expect(second.getByText("The agency stays as a collaborator.").first()).toBeVisible();
  await second.context().close();
});
