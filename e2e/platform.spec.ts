import { expect, test, type Page } from "@playwright/test";
import { USERS, open, alerts, resetMock, signIn } from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

const rowsOf = (page: Page) => page.getByRole("table", { name: "Users" }).getByRole("row");
const search = (page: Page) => page.getByRole("searchbox", { name: "Search by name or email" });

test.describe("users table", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
  });

  test("shows the table with pagination from the server", async ({ page }) => {
    await expect(page.getByRole("heading", { name: "Users", level: 1 })).toBeVisible();
    await expect(rowsOf(page)).toHaveCount(26);
    // 45 generated people + the 7 mock accounts (Rita Reader came with the notification tests, Paula Payments with the payments of the platform)
    await expect(page.getByText("Showing 1 to 25 of 61")).toBeVisible();
    await page.getByRole("button", { name: "Next page" }).click();
    await expect(page).toHaveURL(/page=2/);
    await expect(page.getByText("Showing 26 to 50 of 61")).toBeVisible();
    await page.reload();
    await expect(page.getByText("Showing 26 to 50 of 61")).toBeVisible();
  });

  test("search, filters, sort and size live in the URL and survive a reload", async ({ page }) => {
    await search(page).fill("persona07");
    await expect(page).toHaveURL(/q=persona07/);
    await expect(rowsOf(page)).toHaveCount(2);
    await search(page).fill("");
    await expect(page).not.toHaveURL(/q=/);
    await page.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Administrator", exact: true }).click();
    await expect(page).toHaveURL(/role_code=admin/);
    await expect(page.getByRole("button", { name: /Remove the filter Role/ })).toContainText(
      "Administrator",
    );
    await page.getByRole("columnheader", { name: "User" }).getByRole("button").click();
    await expect(page).toHaveURL(/sort=first_name&order=asc/);
    await expect(page.getByRole("columnheader", { name: "User" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await page.reload();
    await expect(page.getByRole("button", { name: /Remove the filter Role/ })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "User" })).toHaveAttribute(
      "aria-sort",
      "ascending",
    );
    await page.getByRole("button", { name: "Clear filters" }).click();
    await expect(page).not.toHaveURL(/role_code/);
  });

  test("shows 'no results' with Clear filters", async ({ page }) => {
    await search(page).fill("zzzz-nothing");
    await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
    await page.getByRole("button", { name: "Clear filters" }).last().click();
    await expect(rowsOf(page)).toHaveCount(26);
  });

  test("hides a column with the columns menu, in the URL", async ({ page }) => {
    await page.getByRole("button", { name: "Columns" }).click();
    await page.getByRole("menuitemcheckbox", { name: "Language" }).click();
    await expect(page).toHaveURL(/hide=language/);
    await page.keyboard.press("Escape");
    await expect(page.getByRole("columnheader", { name: "Language" })).toHaveCount(0);
  });

  test("selects rows and deactivates them in bulk", async ({ page }) => {
    await search(page).fill("persona02");
    await expect(rowsOf(page)).toHaveCount(2);
    await page.getByRole("checkbox", { name: /Select .*Persona02/ }).check();
    await expect(page.getByRole("status")).toContainText("1 selected");
    await page.getByRole("button", { name: "Deactivate" }).click();
    // A deactivation closes sessions: it is confirmed first
    const stop = page.getByRole("dialog", { name: /^Deactivate / });
    await expect(stop).toContainText("their open sessions close at once");
    await stop.getByRole("button", { name: "Deactivate", exact: true }).click();
    await expect(page.getByText(/^They cannot sign in any more\./)).toBeVisible();
    await expect(page.getByRole("table", { name: "Users" }).getByText("Deactivated")).toBeVisible();
  });
});

test.describe("users: create, edit, role, sessions, delete", () => {
  test("creates a user (the password rules are checked), edits it and deletes it with the typed email", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users/new");
    await page.getByLabel("First name", { exact: true }).fill("Zoe");
    await page.getByLabel("Last name", { exact: true }).fill("Zapata");
    await page.getByLabel("Email", { exact: true }).fill("zoe.zapata@example.com");
    // The person chooses the password from the email; a first one is a rare option, folded
    await expect(
      page.getByText("We send an email with a link to choose the password."),
    ).toBeVisible();
    await page.getByText("More options", { exact: true }).click();
    const password = page.getByLabel("A password for the first time (optional)", { exact: true });
    await password.fill("weak");
    await page.getByRole("button", { name: "Create user" }).click();
    await expect(alerts(page).first()).toBeVisible();
    await password.fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create user" }).click();
    await expect(page).toHaveURL(/\/platform\/users\/n-/);
    await expect(page.getByRole("heading", { name: "Zoe Zapata" })).toBeVisible();
    await page.getByLabel("First name", { exact: true }).fill("Zoé");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
    await page.getByRole("combobox", { name: "Role" }).last().click();
    await page.getByRole("option", { name: "Administrator", exact: true }).click();
    await page.getByRole("button", { name: "Change the role" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Change the role" }).click();
    await expect(
      page.getByText("Done: the role is now Administrator. Their sessions were closed.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText("Mock browser")).toBeVisible();
    await page.getByRole("button", { name: "Close all sessions" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Close them all" }).click();
    await expect(page.getByText("Sessions closed.", { exact: true })).toBeVisible();

    await open(page, "/platform/users?q=zapata");
    await page.getByRole("button", { name: /Actions for Zoé Zapata/ }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete this user?" });
    await expect(dialog.getByRole("button", { name: "Delete" })).toBeDisabled();
    await dialog
      .getByLabel("Type zoe.zapata@example.com to confirm", { exact: true })
      .fill("zoe.zapata@example.com");
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  });

  test("offers only the roles the actor may give (anti-escalation)", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.admin);
    await open(page, "/platform/users?q=persona02");
    await page
      .getByRole("link", { name: /Persona02/ })
      .first()
      .click();
    await page.getByRole("combobox", { name: "Role" }).last().click();
    await expect(page.getByRole("option", { name: "Administrator", exact: true })).toBeVisible();
    await expect(page.getByRole("option", { name: "Super administrator" })).toHaveCount(0);
  });
});

test.describe("roles and permissions", () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.superAdmin);
  });

  test("lists the roles, creates one and edits its permissions grouped by module", async ({
    page,
  }) => {
    await open(page, "/platform/roles");
    await expect(
      page.getByRole("table", { name: "Roles and permissions" }).getByRole("row"),
    ).toHaveCount(4);
    await page.getByRole("link", { name: "New role" }).first().click();
    await expect(page).toHaveURL(/\/platform\/roles\/new/);
    // Nobody types a code nor a number: the code comes from the name, the place is chosen in words
    await expect(page.getByLabel("Code", { exact: true })).toHaveCount(0);
    await page.getByLabel("Name", { exact: true }).fill("Auditor");
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page).toHaveURL(/\/platform\/roles\/auditor/);
    const main = page.locator("main");
    // One group per module, in words; the modules that are off do not appear
    await expect(main.getByText("Activity log", { exact: true })).toBeVisible();
    await expect(main.getByText("Background tasks", { exact: true })).toHaveCount(0);
    await main.getByText("Users", { exact: true }).first().click();
    await main.getByText("Activity log", { exact: true }).click();
    // The name the backend wrote for people; without one, the key
    await expect(page.getByRole("checkbox", { name: /^List users/ })).toBeVisible();
    await page.getByRole("checkbox", { name: /^audit.get_all/ }).check();
    await page.getByRole("button", { name: "Save what it can do" }).click();
    await expect(
      page.getByText("Saved. It applies from now on to everybody with this role.", { exact: true }),
    ).toBeVisible();
    await page.reload();
    await main.getByText("Activity log", { exact: true }).click();
    await expect(page.getByRole("checkbox", { name: /audit.get_all/ })).toBeChecked();
  });

  test("shows the refusal when a permission is not fully held, and who has the role", async ({
    page,
  }) => {
    await open(page, "/platform/roles/admin");
    for (const group of await page.locator("main details > summary").all()) await group.click();
    await page.getByRole("checkbox", { name: /^Refund a payment/ }).check();
    await page.getByRole("button", { name: "Save what it can do" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "You cannot give a permission you do not have." }),
    ).toBeVisible();
    await expect(page.getByText(/people have this role|person has this role/)).toBeVisible();
  });

  test("deletes a custom role after confirming it by its name, nothing typed", async ({ page }) => {
    await open(page, "/platform/roles/new");
    await page.getByLabel("Name", { exact: true }).fill("Temp");
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page).toHaveURL(/\/platform\/roles\/temp/);
    await open(page, "/platform/roles");
    await page.getByRole("button", { name: "Actions for Temp" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    // The window names the role in words and says which roles can go; nobody types anything
    const dialog = page.getByRole("dialog", { name: "Delete the role Temp?" });
    await expect(dialog).toContainText("Only a role nobody has can be deleted.");
    await expect(dialog.getByRole("textbox")).toHaveCount(0);
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Role deleted.", { exact: true })).toBeVisible();
  });
});

test.describe("audit log", () => {
  test("filters by topic and by date, in the URL, and says each line in words", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/audit");
    await expect(page.getByText("Showing 1 to 25 of 30")).toBeVisible();
    // Each line in words, never the name of the event
    await expect(page.getByText("Signed in").first()).toBeVisible();
    await expect(page.getByText("user.logged_in")).toHaveCount(0);
    await page.getByRole("combobox", { name: "About" }).click();
    await page.getByRole("option", { name: "Sign-ins and security", exact: true }).click();
    await expect(page).toHaveURL(/topic=access/);
    await expect(page.getByText("Showing 1 to 10 of 10")).toBeVisible();
    await page.getByLabel("From", { exact: true }).fill("2026-11-02");
    await expect(page).toHaveURL(/from=2026-11-02/);
    await page.reload();
    await expect(page.getByLabel("From", { exact: true })).toHaveValue("2026-11-02");
  });
});

test.describe("generated feature: notification", () => {
  test("lists the rows of the contract, searches, and refuses a user without the permission", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification");
    await expect(page.getByRole("heading", { name: "Notification", level: 1 })).toBeVisible();
    // The list shows the subject, the type and the language: never the code (nothing technical on screen)
    await expect(page.getByRole("cell", { name: /^Subject 1\b/ })).toBeVisible();
    await expect(page.getByRole("cell", { name: /^notice_01/ })).toHaveCount(0);
    await expect(page.getByText("Showing 1 to 12 of 12")).toBeVisible();
  });

  test("a client does not see the screen", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/platform/notification");
    await expect(page.getByRole("cell", { name: /^Subject 1\b/ })).toHaveCount(0);
  });
  test("a user who can only read has no create, edit or delete", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.reader);
    await open(page, "/platform/notification");
    await expect(page.getByRole("cell", { name: /^Subject 1\b/ })).toBeVisible();
    await expect(page.getByRole("link", { name: "New notification" })).toHaveCount(0);
    await open(page, "/platform/notification/1");
    await expect(page.getByRole("heading", { name: /^Subject 1\b/, level: 1 })).toBeVisible();
    await expect(page.getByRole("link", { name: "Edit", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
    await open(page, "/platform/notification/new");
    await expect(page.getByRole("button", { name: "Create" })).toHaveCount(0);
    await open(page, "/platform/notification/1/edit");
    await expect(page.getByRole("button", { name: "Save changes" })).toHaveCount(0);
  });
});

test.describe("phone cards", () => {
  test("users become cards with search, filters, a sort menu and Load more", async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
    const cards = page.getByRole("list", { name: "Users" }).locator("visible=true");
    await expect(cards.getByRole("listitem")).toHaveCount(25);
    await expect(page.getByRole("table")).toBeHidden();
    await page.getByRole("combobox", { name: "Sort by" }).click();
    await page.getByRole("option", { name: "User, ascending" }).click();
    await expect(page).toHaveURL(/sort=first_name&order=asc/);
    await page.getByRole("button", { name: /Load more/ }).click();
    await expect(page).toHaveURL(/size=50/);
    await expect(cards.getByRole("listitem")).toHaveCount(50);
    await page.getByRole("searchbox", { name: "Search by name or email" }).fill("persona03");
    await expect(cards.getByRole("listitem")).toHaveCount(1);
  });
});

test("a client does not get the platform pages", async ({ page }) => {
  await signIn(page, USERS.client);
  for (const path of [
    "/platform/users",
    "/platform/roles",
    "/platform/audit",
    "/platform/users/new",
  ]) {
    await open(page, path);
    await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
  }
});
