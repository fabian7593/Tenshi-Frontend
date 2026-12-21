import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E } from "./env";
import { expectNoViolations } from "./axe";
import { THEMES, USERS, inLanguage, mockCalls, open, resetMock, signIn, useTheme } from "./helpers";

const ACCOUNTS = {
  owner: USERS.owner,
  manager: "mara.manager@example.com",
  member: "mia.member@example.com",
  support: "sol.support@example.com",
} as const;

/** `ORG_CUSTOM_ROLES` of the mock: off by default, like the backend. */
const customRoles = (request: APIRequestContext, on: boolean) =>
  request.post(`${E2E.mockUrl}/__custom_roles`, { data: { on } });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await customRoles(request, true);
});

const roleRow = (page: Page, code: string) => page.getByTestId(`role-row-${code}`);
const toggle = (page: Page, name: string) => page.getByRole("switch", { name, exact: true });

/** The place among the roles is chosen by name; its exact number is folded under the list. */
const exactLevel = (page: Page) => page.getByLabel("Adjust the exact place", { exact: true });

async function setLevel(page: Page, level: string): Promise<void> {
  await page.locator("summary", { hasText: "Adjust the exact place" }).click();
  await exactLevel(page).fill(level);
}

/** Makes a role of the company's own from the editor and waits for the list. */
async function makeRole(
  page: Page,
  name: string,
  options: { level?: string; permissions?: string[] } = {},
): Promise<void> {
  await open(page, "/org/roles/new");
  await page.getByLabel("Name", { exact: true }).fill(name);
  if (options.level !== undefined) await setLevel(page, options.level);
  for (const permission of options.permissions ?? []) await toggle(page, permission).click();
  await page.getByRole("button", { name: "Create role" }).click();
  await expect(page).toHaveURL(/\/org\/roles$/);
}

const memberRow = (page: Page, name: string) =>
  page.getByRole("row", { name: new RegExp(name) }).and(page.locator(":visible"));

test.describe("roles of the company", () => {
  test("the owner makes a role with permissions, edits it and gives it to a member", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    // The tab is where the settings are: Members, Invitations, Roles, Settings
    const tabs = page.getByRole("navigation", { name: "Company sections" });
    await expect(tabs.getByRole("link")).toHaveText([
      "Members",
      "Invitations",
      "Roles",
      "Settings",
    ]);
    await tabs.getByRole("link", { name: "Roles" }).click();
    await expect(page).toHaveURL(/\/org\/roles$/);
    const menu = page.getByRole("navigation", { name: "Main menu" }).and(page.locator(":visible"));
    await expect(menu.getByRole("link", { name: "Company" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    // Nothing is assumed: the company has an owner, a manager, support, billing and members, and no administrator
    for (const code of ["owner", "manager", "support", "billing", "member"]) {
      await expect(roleRow(page, code)).toBeVisible();
    }
    await expect(roleRow(page, "admin")).toHaveCount(0);
    await expect(roleRow(page, "owner")).toContainText("You");

    await page.getByRole("link", { name: "New role" }).click();
    await expect(page).toHaveURL(/\/org\/roles\/new$/);
    await page.getByLabel("Name", { exact: true }).fill("Editor");
    await page.getByLabel("Description", { exact: true }).fill("Edits the projects");
    // The place is said with the names of the roles it goes over
    await page.getByRole("radio", { name: /^Above Support/ }).click();
    await setLevel(page, "40");
    await expect(page.getByTestId("level-value")).toHaveText("40");
    for (const name of ["See the projects", "Create projects", "Edit projects"]) {
      await toggle(page, name).click();
    }
    await page.getByRole("combobox", { name: "Reach of Edit projects" }).click();
    await page.getByRole("option", { name: "Only their own" }).click();
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page).toHaveURL(/\/org\/roles$/);
    await expect(roleRow(page, "editor")).toContainText("Own role");
    await expect(roleRow(page, "editor")).toContainText("Edits the projects");

    // Edit it: the permissions come back as they were saved
    await page.getByRole("link", { name: "Edit the role Editor" }).click();
    await expect(page).toHaveURL(/\/org\/roles\/editor$/);
    await expect(toggle(page, "Edit projects")).toBeChecked();
    await expect(page.getByRole("combobox", { name: "Reach of Edit projects" })).toHaveText(
      "Only their own",
    );
    await expect(toggle(page, "Delete projects")).not.toBeChecked();
    await page.getByLabel("Name", { exact: true }).fill("Content editor");
    await toggle(page, "Delete projects").click();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/org\/roles$/);
    await expect(roleRow(page, "editor")).toContainText("Content editor");

    // The role select of Members already sees it
    await open(page, "/org/members");
    await memberRow(page, "Mia Member")
      .getByRole("button", { name: /actions/i })
      .click();
    await page.getByRole("menuitem", { name: "Change role" }).click();
    await page.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Content editor" }).click();
    await page.getByRole("button", { name: "Save role" }).click();
    await expect(memberRow(page, "Mia Member")).toContainText("Content editor");

    const calls = await mockCalls(request);
    for (const [method, path] of [
      ["POST", "/organization_role/add"],
      ["PUT", "/organization_role/edit"],
      ["GET", "/organization_role/permissions"],
    ]) {
      expect(calls.some((call) => call.method === method && call.path === path)).toBe(true);
    }
  });

  test("permissions without texts show their key, and the names follow the language", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/roles/new");
    await expect(page.getByTestId("permission-project.archive")).toContainText("project.archive");
    await expect(page.getByTestId("group-project")).toContainText("Project");
    await expect(page.getByTestId("group-organizations")).toContainText("Company");
    await expect(page.getByTestId("permission-project.get_all")).toContainText("See the projects");
    await inLanguage(page, "Español", "es");
    await expect
      .poll(async () =>
        (await mockCalls(request)).some(
          (call) => call.method === "PUT" && call.path === "/me/preferences",
        ),
      )
      .toBe(true);
    await open(page, "/org/roles/new");
    await expect(page.getByTestId("permission-project.get_all")).toContainText("Ver los proyectos");
  });

  test("editing a template makes the copy of the company, and the copy goes back to the template", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/roles");
    await expect(roleRow(page, "manager")).toContainText("Template");
    await page.getByRole("link", { name: "Edit the role Manager" }).click();
    // It says what saving does, and that the level stays
    await expect(page.getByTestId("template-notice")).toContainText("does not change");
    await expect(page.getByTestId("level-fixed")).toContainText("It can manage");
    await page
      .getByLabel("Description", { exact: true })
      .fill("Looks after the team and the plans");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/org\/roles$/);
    await expect(roleRow(page, "manager")).toContainText("Customized");
    await expect(roleRow(page, "manager")).toContainText("Based on Manager");

    await page.getByRole("link", { name: "Edit the role Manager" }).click();
    await expect(page.getByTestId("template-notice")).toHaveCount(0);
    await expect(page.getByTestId("based-on")).toContainText("Based on the template Manager");
    await page.getByRole("button", { name: "Go back to the template" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Go back to the template for Manager?");
    await dialog.getByRole("button", { name: "Go back to the template" }).click();
    await expect(page).toHaveURL(/\/org\/roles$/);
    await expect(roleRow(page, "manager")).toContainText("Template");
    await expect(roleRow(page, "manager")).not.toContainText("Customized");
  });

  test("a role that people have cannot be deleted, and says how many", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/roles/support");
    await expect(page.getByRole("button", { name: "Delete role" })).toBeDisabled();
    await expect(page.getByTestId("delete-blocked")).toContainText(
      "1 person has this role. Give them another role first.",
    );
  });

  test("a role nobody has is deleted by typing its name", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await makeRole(page, "Temp");
    await page.getByRole("link", { name: "Edit the role Temp" }).click();
    await page.getByRole("button", { name: "Delete role" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Delete the role Temp?");
    const confirm = dialog.getByRole("button", { name: "Delete role" });
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(/Type/).fill("Tem");
    await expect(confirm).toBeDisabled();
    await dialog.getByLabel(/Type/).fill("Temp");
    await confirm.click();
    await expect(page).toHaveURL(/\/org\/roles$/);
    await expect(roleRow(page, "temp")).toHaveCount(0);
  });

  test("the backend refuses to delete a role that an invitation still offers, with the text of the web", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await makeRole(page, "Guest");
    // Invitations already offer the new role
    await open(page, "/org/invitations");
    await page.getByLabel("Email", { exact: true }).fill("guest.one@example.com");
    await page.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Guest" }).click();
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByTestId("delivery")).toBeVisible();
    await open(page, "/org/roles/guest");
    await page.getByRole("button", { name: "Delete role" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByLabel(/Type/).fill("Guest");
    await dialog.getByRole("button", { name: "Delete role" }).click();
    await expect(dialog).toContainText("People or invitations still use this role");
    await expect(dialog).not.toContainText("INTERNAL-ONLY");
  });

  test("a role with role_manage but fewer permissions sees the switches it cannot give turned off", async ({
    page,
  }) => {
    await signIn(page, ACCOUNTS.manager);
    await open(page, "/org");
    await expect(page).toHaveURL(/\/org\/members$/);
    const tabs = page.getByRole("navigation", { name: "Company sections" });
    await tabs.getByRole("link", { name: "Roles" }).click();
    // The own role is read-only and marked; nothing above it is drawn
    await expect(roleRow(page, "manager")).toContainText("You");
    await expect(roleRow(page, "manager")).toContainText("Your role");
    await expect(roleRow(page, "owner")).toHaveCount(0);
    await expect(page.getByTestId("roles-table")).not.toContainText("Owner");
    await expect(page.getByRole("link", { name: "Edit the role Manager" })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Edit the role Support" })).toBeVisible();

    await page.getByRole("link", { name: "New role" }).click();
    await expect(exactLevel(page)).toHaveAttribute("max", "49");
    const closed = toggle(page, "Rename the company");
    await expect(closed).toBeDisabled();
    await expect(page.getByTestId("permission-organization.update")).toContainText(
      "You do not have it, so you cannot give it.",
    );
    await expect(toggle(page, "See the members")).toBeEnabled();
    // It holds "edit projects" for its own rows only: it cannot give "everything"
    await toggle(page, "Edit projects").click();
    await expect(page.getByRole("combobox", { name: "Reach of Edit projects" })).toHaveText(
      "Only their own",
    );
    await page.getByRole("combobox", { name: "Reach of Edit projects" }).click();
    await expect(page.getByRole("option", { name: "Everything" })).toHaveCount(0);
    await page.keyboard.press("Escape");
  });

  test("a switch forced on in the page is still refused: the server has the last word", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.manager);
    await open(page, "/org/roles/new");
    await page.getByLabel("Name", { exact: true }).fill("Forced role");
    // 1. Someone removes `disabled` in the browser's tools and clicks: the page still ignores it
    const closed = toggle(page, "Rename the company");
    await expect(closed).toBeDisabled();
    await closed.evaluate((element) => {
      element.removeAttribute("disabled");
    });
    await closed.click({ force: true });
    await expect(closed).toHaveAttribute("aria-checked", "false");
    // 2. Someone edits the request the page sends and adds the permission they do not hold
    let tampered = false;
    await page.route("**/org/roles/new", async (route) => {
      const sent = route.request();
      const body = sent.postData() ?? "";
      if (sent.method() !== "POST" || sent.headers()["next-action"] === undefined) {
        await route.continue();
        return;
      }
      const forced = body.replace(
        '"permissions":[]',
        '"permissions":[{"key":"organization.update","scope":"all"}]',
      );
      tampered = forced !== body;
      await route.continue({ postData: forced });
    });
    await page.getByRole("button", { name: "Create role" }).click();
    // The backend refuses it, the web says why, and nothing is made
    await expect(page.getByText("You cannot give a permission you do not have.")).toBeVisible();
    expect(tampered).toBe(true);
    await expect(page).toHaveURL(/\/org\/roles\/new$/);
    const refused = (await mockCalls(request)).filter(
      (call) => call.method === "POST" && call.path === "/organization_role/add",
    );
    expect(refused.map((call) => call.status)).toEqual([403]);
    await open(page, "/org/roles");
    await expect(page.getByTestId("roles-table")).not.toContainText("Forced role");
  });

  test("without role_manage there is no tab and the page does not open", async ({ page }) => {
    for (const email of [ACCOUNTS.support, ACCOUNTS.member]) {
      await page.context().clearCookies();
      await signIn(page, email);
      await open(page, "/org/settings");
      const tabs = page.getByRole("navigation", { name: "Company sections" });
      await expect(tabs.getByRole("link", { name: "Settings" })).toBeVisible();
      await expect(tabs.getByRole("link", { name: "Roles" })).toHaveCount(0);
      await open(page, "/org/roles");
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
      await open(page, "/org/roles/new");
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
    }
  });

  test("the command palette lists Roles when companies edit their roles", async ({ page }) => {
    await signIn(page, ACCOUNTS.owner);
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Command palette" });
    await expect(dialog.getByRole("option", { name: /Roles/ })).toBeVisible();
  });
});

test.describe("modes where the roles are fixed", () => {
  test("with ORG_CUSTOM_ROLES off there is no tab, no page and no palette entry", async ({
    page,
    request,
  }) => {
    await customRoles(request, false);
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/members");
    const tabs = page.getByRole("navigation", { name: "Company sections" });
    await expect(tabs.getByRole("link", { name: "Members" })).toBeVisible();
    await expect(tabs.getByRole("link", { name: "Roles" })).toHaveCount(0);
    for (const path of ["/org/roles", "/org/roles/new", "/org/roles/manager"]) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
    await page.goto("/org/members");
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Command palette" });
    await expect(dialog.getByRole("option", { name: /Members/ })).toBeVisible();
    await expect(dialog.getByRole("option", { name: /Roles/ })).toHaveCount(0);
  });

  test("a single-company app has nothing of this", async ({ page }) => {
    await signIn(page, USERS.admin);
    for (const path of ["/org/roles", "/org/roles/new"]) {
      expect((await page.goto(path))?.status()).toBe(404);
    }
  });

  test("a change after the app turned the switch off shows the text of the web", async ({
    page,
    request,
  }) => {
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/roles/new");
    await page.getByLabel("Name", { exact: true }).fill("Late");
    await customRoles(request, false);
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "fixed" })).toBeVisible();
    await expect(page).toHaveURL(/\/org\/roles\/new$/);
  });
});

test.describe("the roles on a phone", () => {
  test("the ladder and the editor fit in 390 pixels", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await signIn(page, ACCOUNTS.owner);
    const overflow = () =>
      page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
    await open(page, "/org/roles");
    await expect(roleRow(page, "manager")).toContainText("Support");
    await expect(roleRow(page, "manager")).toContainText("Edit");
    expect(await overflow()).toBeLessThanOrEqual(0);
    await open(page, "/org/roles/manager");
    await expect(page.getByRole("button", { name: "Save changes" })).toBeVisible();
    expect(await overflow()).toBeLessThanOrEqual(0);
    await open(page, "/org/roles/new");
    expect(await overflow()).toBeLessThanOrEqual(0);
  });
});

test.describe("the roles on a laptop", () => {
  test("next to the menu, at 1024 pixels, the table fits: the button of each row is whole", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1024, height: 800 });
    await signIn(page, ACCOUNTS.owner);
    await open(page, "/org/roles");
    await expect(roleRow(page, "manager")).toContainText("Edit");
    const table = page.getByTestId("roles-table");
    const spare = await table.evaluate(
      (element) => (element.parentElement?.clientWidth ?? 0) - element.scrollWidth,
    );
    expect(spare).toBeGreaterThanOrEqual(0);
    // People and permissions are still said, under the name of the role
    await expect(roleRow(page, "manager")).toContainText("permission");
  });
});

test.describe("accessibility of the roles", () => {
  for (const theme of THEMES) {
    test(`the ladder, the editors and the windows pass axe, ${theme} theme`, async ({ page }) => {
      await signIn(page, ACCOUNTS.owner);
      // The sign-in writes the preference of the account: the theme of the test is set after it
      await useTheme(page, theme);
      await open(page, "/org/roles");
      await expectNoViolations(page, `roles ${theme}`);
      await open(page, "/org/roles/new");
      await expectNoViolations(page, `new role ${theme}`);
      await open(page, "/org/roles/manager");
      await expectNoViolations(page, `template ${theme}`);
      await page.getByLabel("Description", { exact: true }).fill("Looks after the team");
      await page.getByRole("button", { name: "Save changes" }).click();
      await expect(page).toHaveURL(/\/org\/roles$/);
      await open(page, "/org/roles/manager");
      await page.getByRole("button", { name: "Go back to the template" }).click();
      await expectNoViolations(page, `reset window ${theme}`, true);
      await page.keyboard.press("Escape");
      await open(page, "/org/roles/support");
      await expectNoViolations(page, `own role ${theme}`);
    });
  }
});
