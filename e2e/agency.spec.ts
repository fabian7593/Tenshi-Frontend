import { expect, test, type APIRequestContext, type Locator, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, resetMock, signIn, useTheme, visible } from "./helpers";

const MANAGER = "mara.manager@example.com";
const NEWCOMER = "nora.nocompany@example.com";

const tenancy = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__tenancy`, { data });

const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

/** Turns the agency on with Acme as the agency (two client spaces). */
const agencyOn = (request: APIRequestContext, more: Record<string, unknown> = {}) =>
  tenancy(request, { sub_accounts: true, ...more });

/** The owner of Acme lets her own role into every client space, so she can enter them. */
async function ownerRule(page: Page): Promise<void> {
  await open(page, "/org/team-access");
  const row = page.getByTestId("rule-owner");
  await row.getByRole("combobox", { name: /Role in the spaces/ }).click();
  await page.getByRole("option", { name: "Manager" }).click();
  await row.getByRole("combobox", { name: /Where/ }).click();
  await page.getByRole("option", { name: "All clients" }).click();
  await row.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Rule saved.").first()).toBeVisible();
}

async function enter(page: Page, client: string): Promise<void> {
  await open(page, "/org/clients");
  await page
    .getByRole("row", { name: new RegExp(client) })
    .and(page.locator(":visible"))
    .getByRole("button", { name: /actions/i })
    .click();
  await page.getByRole("menuitem", { name: "Enter" }).click();
  await expect(page.getByTestId("agency-strip")).toContainText(client);
}

test.describe("the clients of an agency", () => {
  test("with the switch off there are no client pages and no tabs", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "Clients" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Team access" })).toHaveCount(0);
    expect((await page.goto("/org/clients"))?.status()).toBe(404);
  });

  test("the list, the overview and a new client up to the limit of the plan", async ({
    page,
    request,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/org/clients");
    await expect(page.getByTestId("clients-overview")).toBeVisible();
    await expect(page.getByRole("link", { name: "Bella Bakery" }).first()).toBeVisible();
    await expect(page.getByRole("link", { name: "Casa Cafe" }).first()).toBeVisible();
    // The agency pays: each row says so
    await expect(page.getByText("Covered by Acme Inc.").first()).toBeVisible();
    // The totals per plan show the name of the plan, never its code
    await expect(page.getByTestId("clients-overview")).toContainText("Pro: 2");
    await expect(page.getByTestId("clients-overview")).not.toContainText("pro: 2");

    // The search looks in every client, not only in the ones of this page
    await page.getByRole("searchbox", { name: "Search clients" }).fill("Bella");
    await expect(page.getByRole("link", { name: "Casa Cafe" })).toHaveCount(0);
    await page.getByRole("searchbox", { name: "Search clients" }).fill("");

    // The third client fits the plan of three
    await page.getByTestId("new-client").click();
    await page.getByLabel("Client name", { exact: true }).fill("Dot Dairy");
    await page.getByRole("button", { name: "Create client" }).click();
    await expect(page.getByRole("link", { name: "Dot Dairy" }).first()).toBeVisible();

    // The fourth does not: the sheet to change the plan opens by itself
    await page.getByTestId("new-client").click();
    await page.getByLabel("Client name", { exact: true }).fill("Eve Eatery");
    await page.getByRole("button", { name: "Create client" }).click();
    await expect(
      page
        .getByRole("dialog")
        .getByText(/Change plan|plan/i)
        .first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Eve Eatery" })).toHaveCount(0);
  });

  test("when each client pays for itself nothing is covered, and the limit of the plan still applies", async ({
    page,
    request,
  }) => {
    await agencyOn(request, { billing: "each", client_limit: 3 });
    await signIn(page, USERS.owner);
    await open(page, "/org/clients");
    await expect(page.getByText("Covered by Acme Inc.")).toHaveCount(0);
    await expect(page.getByText("Pays for itself").first()).toBeVisible();
    await page.getByTestId("new-client").click();
    await page.getByLabel("Client name", { exact: true }).fill("Free Fruit");
    await page.getByRole("button", { name: "Create client" }).click();
    await expect(page.getByRole("link", { name: "Free Fruit" }).first()).toBeVisible();
    // A space that pays for itself is still one more space of the agency: the fourth is refused like with "parent"
    await page.getByTestId("new-client").click();
    await page.getByLabel("Client name", { exact: true }).fill("Gold Grill");
    await page.getByRole("button", { name: "Create client" }).click();
    await expect(
      page
        .getByRole("dialog")
        .getByText(/Change plan|plan/i)
        .first(),
    ).toBeVisible();
    await expect(page.getByRole("link", { name: "Gold Grill" })).toHaveCount(0);
  });

  test("a rule gives a role its access and removing it takes it away", async ({
    page,
    request,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/org/team-access");
    await expect(page.getByTestId("rules")).toContainText(/closes the open sessions/);
    await ownerRule(page);
    await open(page, "/org/team-access");
    // "No access" and Save is how a rule is taken away
    const row = page.getByTestId("rule-owner");
    await row.getByRole("combobox", { name: /Role in the spaces/ }).click();
    await page.getByRole("option", { name: "No access" }).click();
    await row.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Rule removed.").first()).toBeVisible();
  });

  test("Clients and Team access explain who to invite where, in a short tip", async ({
    page,
    request,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    for (const path of ["/org/clients", "/org/team-access"]) {
      await open(page, path);
      await expect(page.getByTestId("invite-help")).toContainText("Who do I invite where?");
      await page.getByRole("button", { name: "More about who to invite where" }).focus();
      await expect(page.getByRole("note")).toContainText("invite them to the agency");
      await expect(page.getByRole("note")).toContainText("Members");
      await page.keyboard.press("Escape");
    }
  });

  test("a person without the right to read clients has no tabs and no pages", async ({
    page,
    request,
  }) => {
    await agencyOn(request);
    await signIn(page, MANAGER);
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "Clients" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Team access" })).toHaveCount(0);
    for (const path of ["/org/clients", "/org/team-access"])
      expect((await page.goto(path))?.status(), path).toBe(404);
  });
});

test.describe("entering a client", () => {
  test("an assigned person enters, sees the strip and goes back", async ({
    page,
    request,
    browser,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    // The rule: managers of the agency enter the clients they are assigned to
    await open(page, "/org/team-access");
    const row = page.getByTestId("rule-manager");
    await row.getByRole("combobox", { name: /Role in the spaces/ }).click();
    await page.getByRole("option", { name: "Member", exact: true }).click();
    await row.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Rule saved.").first()).toBeVisible();

    // The assignment: Mara to Bella Bakery only
    await open(page, "/org/clients");
    await page.getByRole("link", { name: "Bella Bakery" }).first().click();
    const assignments = page.getByTestId("assignments");
    await assignments.getByRole("combobox", { name: "Person to assign" }).click();
    await page.getByRole("option", { name: /Mara/ }).click();
    await assignments.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(assignments).toContainText("mara.manager@example.com");

    const other = await browser.newContext();
    const second = await other.newPage();
    await signIn(second, MANAGER);
    await switcher(second, "Acme Inc.").click();
    await expect(second.getByTestId("client-group")).toContainText("Clients of Acme Inc.");
    await expect(second.getByTestId("client-group")).not.toContainText("Casa Cafe");
    await second.getByRole("menuitem", { name: /Bella Bakery/ }).click();
    await expect(second.getByTestId("agency-strip")).toContainText(
      "You are in Bella Bakery, of Acme Inc.",
    );
    await second.getByRole("button", { name: "Back to the agency" }).first().click();
    await expect(second.getByTestId("agency-strip")).toHaveCount(0);
    await expect(switcher(second, "Acme Inc.")).toBeVisible();
    await other.close();
  });

  test("the owner of the agency enters from the list once her own role has a rule", async ({
    page,
    request,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    await ownerRule(page);
    await enter(page, "Bella Bakery");
    await expect(page.getByTestId("agency-strip")).toContainText(
      "You are in Bella Bakery, of Acme Inc.",
    );
    // Inside, the client space shows its own name in the switcher and the way back
    await expect(switcher(page, "Bella Bakery")).toBeVisible();
    await page.getByRole("button", { name: "Back to the agency" }).first().click();
    await expect(page.getByTestId("agency-strip")).toHaveCount(0);
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
  });

  test("the switcher lists the clients only from their agency, with no sideways scroll", async ({
    page,
    request,
  }) => {
    /** How far a list of the switcher scrolls sideways (only boxes that can scroll: a long name is cut, not scrolled). */
    const sideways = (box: Locator) =>
      box.evaluate((element) =>
        Math.max(
          0,
          ...[element, ...element.querySelectorAll<HTMLElement>("*")]
            .filter((item) => ["auto", "scroll"].includes(getComputedStyle(item).overflowX))
            .map((item) => item.scrollWidth - item.clientWidth),
        ),
      );
    await agencyOn(request);
    await signIn(page, USERS.owner);
    await ownerRule(page);
    await switcher(page, "Acme Inc.").click();
    const menu = page.getByRole("menu");
    await expect(menu.getByTestId("client-group")).toContainText("Clients of Acme Inc.");
    expect(await sideways(menu)).toBe(0);

    // From a company that is not of the agency, none of its clients are listed
    await menu.getByRole("menuitemradio", { name: /Globex/ }).click();
    await expect(switcher(page, "Globex")).toBeVisible();
    await switcher(page, "Globex").click();
    await expect(
      page.getByRole("menu").getByRole("menuitemradio", { name: /Acme Inc\./ }),
    ).toBeVisible();
    await expect(page.getByTestId("client-group")).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: /Bella Bakery/ })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // On a phone the companies open in a sheet that fits; back in the agency, its clients are there again
    await page.setViewportSize({ width: 390, height: 844 });
    await switcher(page, "Globex").click();
    const sheet = page.getByRole("dialog", { name: "Your companies" });
    await expect(sheet.getByRole("region")).toHaveCount(0);
    await sheet.getByRole("button", { name: /Acme Inc\./ }).click();
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
    await switcher(page, "Acme Inc.").click();
    await expect(sheet.getByRole("region", { name: "Clients of Acme Inc." })).toBeVisible();
    expect(await sideways(sheet)).toBe(0);
  });

  test("a person who is no longer assigned is told so", async ({ page, request, browser }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/org/team-access");
    const row = page.getByTestId("rule-manager");
    await row.getByRole("combobox", { name: /Role in the spaces/ }).click();
    await page.getByRole("option", { name: "Member", exact: true }).click();
    await row.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Rule saved.").first()).toBeVisible();
    await open(page, "/org/clients");
    await page.getByRole("link", { name: "Casa Cafe" }).first().click();
    const assignments = page.getByTestId("assignments");
    await assignments.getByRole("combobox", { name: "Person to assign" }).click();
    await page.getByRole("option", { name: /Mara/ }).click();
    await assignments.getByRole("button", { name: "Assign", exact: true }).click();
    await expect(assignments).toContainText("mara.manager@example.com");

    const other = await browser.newContext();
    const second = await other.newPage();
    await signIn(second, MANAGER);
    await switcher(second, "Acme Inc.").click();
    await expect(second.getByRole("menuitem", { name: /Casa Cafe/ })).toBeVisible();
    await second.keyboard.press("Escape");

    // The owner removes the assignment while Mara still has the menu open
    await assignments.getByRole("button", { name: /Remove Mara/ }).click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: /Remove Mara/ })
      .click();
    await expect(assignments).not.toContainText("mara.manager@example.com");
    await switcher(second, "Acme Inc.").click();
    await second.getByRole("menuitem", { name: /Casa Cafe/ }).click();
    await expect(second.getByText("You are not assigned to this client.").first()).toBeVisible();
    await other.close();
  });
});

/**
 * Puts Nora in a client space as one of its people. The mock control stands for "invite from Invitations and accept":
 * an agency person cannot send that invitation in the mock (the roles below a derived role are not listed there); the
 * real-backend test does it through the screens.
 */
async function addToClient(
  page: Page,
  request: APIRequestContext,
  client: string,
  role = "member",
  email: string = NEWCOMER,
): Promise<void> {
  await open(page, "/org/clients");
  const href = await page.getByRole("link", { name: client }).first().getAttribute("href");
  const id = href?.split("/").pop() ?? "";
  expect(id).toMatch(/^ws-/);
  const added = await request.post(`${E2E.mockUrl}/__member`, {
    data: { email, id, role },
  });
  expect(added.ok()).toBe(true);
}

test.describe("handing a client over", () => {
  test("invite first, then choose the person and type the name; the client decides about the agency", async ({
    page,
    request,
    browser,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    // With nobody of the client inside there is nobody to choose: the card says it and takes the person to invite them
    await open(page, "/org/clients");
    await page.getByRole("link", { name: "Bella Bakery" }).first().click();
    const card = page.getByTestId("transfer-card");
    await expect(card).toContainText("Nobody of Bella Bakery has joined this space yet");
    await expect(
      card.getByRole("button", { name: "Invite someone of Bella Bakery" }),
    ).toBeVisible();
    await addToClient(page, request, "Bella Bakery");

    await page.getByRole("link", { name: "Bella Bakery" }).first().click();
    const typedName = () => page.getByRole("dialog").getByLabel(/^Type .* to confirm$/);
    await card.getByRole("combobox", { name: "New owner" }).click();
    await page.getByRole("option", { name: new RegExp(NEWCOMER) }).click();
    await card.getByRole("button", { name: "Hand over…" }).click();
    const confirm = page.getByRole("dialog").getByRole("button", { name: "Hand over" });
    // The name has to be typed in full
    await typedName().fill("Bella");
    await expect(confirm).toBeDisabled();
    await typedName().fill("Bella Bakery");
    await confirm.click();
    await expect(page.getByText(/Bella Bakery was handed over/).first()).toBeVisible();

    // The client side: the new owner decides about the agency
    const other = await browser.newContext();
    const second = await other.newPage();
    await signIn(second, NEWCOMER);
    await open(second, "/org/settings");
    const section = second.getByTestId("agency-section");
    await expect(section).toContainText("Acme Inc. handed this space over to you");
    await section.getByRole("button", { name: "Keep agency" }).click();
    await expect(second.getByText("The agency stays as a collaborator.").first()).toBeVisible();
    await expect(section).toContainText("stays as a collaborator");

    await second.getByRole("button", { name: "Remove agency…" }).click();
    const dialog = second.getByRole("dialog");
    await dialog.getByLabel(/^Type .* to confirm$/).fill("Acme Inc.");
    await dialog.getByRole("button", { name: "Remove agency" }).click();
    await expect(second.getByText("The agency was removed.").first()).toBeVisible();
    await other.close();
  });

  test("the people of a client never see the agency, and their billing is covered with no pay buttons", async ({
    page,
    request,
    browser,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    // Ana has the billing module on in the mock; she is the owner of the space for the client
    await addToClient(page, request, "Bella Bakery", "owner", USERS.client);

    const other = await browser.newContext();
    const second = await other.newPage();
    await signIn(second, USERS.client);
    await open(second, "/org/members");
    await expect(second.getByTestId("agency-strip")).toHaveCount(0);
    await expect(second.getByTestId("client-group")).toHaveCount(0);
    await expect(second.getByRole("link", { name: "Clients" })).toHaveCount(0);
    await expect(second.getByRole("link", { name: "Team access" })).toHaveCount(0);
    expect((await second.goto("/org/clients"))?.status()).toBe(404);
    await expect(second.getByText("Acme Inc.")).toHaveCount(0);

    // The space is paid by the agency: the people of the client read it without the name of the agency
    await open(second, "/billing");
    await expect(second.getByText("Covered by the managing account").first()).toBeVisible();
    await expect(
      second.getByRole("button", { name: /Subscribe|Pay|Upgrade|Change to/ }),
    ).toHaveCount(0);
    await expect(second.getByRole("link", { name: /Change plan|Upgrade/ })).toHaveCount(0);
    await expect(second.getByText("Acme Inc.")).toHaveCount(0);
    await open(second, "/billing/plans");
    await expect(second.getByText("Covered by the managing account").first()).toBeVisible();
    await other.close();
  });

  test("with each space paying for itself nothing is covered", async ({
    page,
    request,
    browser,
  }) => {
    await agencyOn(request, { billing: "each" });
    await signIn(page, USERS.owner);
    await addToClient(page, request, "Bella Bakery", "owner", USERS.client);
    const other = await browser.newContext();
    const second = await other.newPage();
    await signIn(second, USERS.client);
    await open(second, "/billing");
    await expect(second.getByText(/Covered by/)).toHaveCount(0);
    await other.close();
  });
});

test.describe("the agency on every screen", () => {
  test("phone: the clients, the detail and the rules fit at 390", async ({ page, request }) => {
    await agencyOn(request);
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.owner);
    for (const path of ["/org/clients", "/org/team-access"]) {
      await open(page, path);
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
    await open(page, "/org/clients");
    await page.getByRole("link", { name: "Bella Bakery" }).first().click();
    await expect(page.getByTestId("assignments")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  test("keyboard: the new client dialog opens, traps focus and closes with Escape", async ({
    page,
    request,
  }) => {
    await agencyOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/org/clients");
    await page.getByTestId("new-client").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByLabel("Client name", { exact: true })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByLabel("Client name", { exact: true })).toHaveCount(0);
    await expect(page.getByTestId("new-client")).toBeFocused();
  });

  for (const theme of THEMES) {
    test(`passes axe, ${theme} theme`, async ({ page, request }) => {
      await agencyOn(request);
      await useTheme(page, theme);
      await signIn(page, USERS.owner);
      for (const path of ["/org/clients", "/org/team-access"]) {
        await open(page, path);
        await expectNoViolations(page, `${path} ${theme}`);
      }
      await open(page, "/org/clients");
      await page.getByRole("link", { name: "Bella Bakery" }).first().click();
      await expect(page.getByTestId("assignments")).toBeVisible();
      await expectNoViolations(page, `client detail ${theme}`);
    });
  }
});
