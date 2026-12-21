import { expect, test, type Page } from "@playwright/test";
import { USERS, open, alerts, configureMock, resetMock, signIn } from "./helpers";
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
    await expect(page.getByText("Deactivated.", { exact: true })).toBeVisible();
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
    await page.getByLabel("First name").fill("Zoe");
    await page.getByLabel("Last name").fill("Zapata");
    await page.getByLabel("Email").fill("zoe.zapata@example.com");
    await page.getByLabel("Password", { exact: true }).fill("weak");
    await page.getByRole("button", { name: "Create user" }).click();
    await expect(alerts(page).first()).toBeVisible();
    await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create user" }).click();
    await expect(page).toHaveURL(/\/platform\/users\/n-/);
    await expect(page.getByRole("heading", { name: "Zoe Zapata" })).toBeVisible();
    await page.getByLabel("First name").fill("Zoé");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Saved.", { exact: true })).toBeVisible();
    await page.getByRole("combobox", { name: "Role" }).last().click();
    await page.getByRole("option", { name: "Administrator", exact: true }).click();
    await page.getByRole("button", { name: "Change the role" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Change the role" }).click();
    await expect(page.getByText("The role changed.", { exact: true })).toBeVisible();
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
      .getByLabel("Type zoe.zapata@example.com to confirm")
      .fill("zoe.zapata@example.com");
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  });

  test("shows the refusal of the backend when the role is above the actor (anti-escalation)", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.admin);
    await open(page, "/platform/users?q=persona02");
    await page
      .getByRole("link", { name: /Persona02/ })
      .first()
      .click();
    await page.getByRole("combobox", { name: "Role" }).last().click();
    await page.getByRole("option", { name: "Super administrator" }).click();
    await page.getByRole("button", { name: "Change the role" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Change the role" }).click();
    await expect(page.getByText("You cannot give a permission you do not have.")).toBeVisible();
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
    // The search of the list is also "Code": the fields are the ones of the new page
    await expect(page).toHaveURL(/\/platform\/roles\/new/);
    await page.getByLabel("Code").fill("auditor");
    await page.getByLabel("Name").fill("Auditor");
    await page.getByLabel("Level").fill("20");
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page).toHaveURL(/\/platform\/roles\/auditor/);
    await expect(page.getByRole("region", { name: "audit" })).toBeVisible();
    await expect(page.getByRole("region", { name: "users" })).toBeVisible();
    await expect(page.getByRole("region", { name: "queue" })).toHaveCount(0);
    // The name the backend wrote for people, with the key beside it; without one, the key
    await expect(page.getByRole("checkbox", { name: /^List users.*user\.get_all/ })).toBeVisible();
    await page.getByRole("checkbox", { name: /^audit.get_all/ }).check();
    await page.getByRole("button", { name: "Save permissions" }).click();
    await expect(page.getByText("Permissions saved.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("checkbox", { name: /audit.get_all/ })).toBeChecked();
  });

  test("shows the refusal when a permission is not fully held, and who has the role", async ({
    page,
  }) => {
    await open(page, "/platform/roles/admin");
    await page.getByRole("checkbox", { name: /billing.refund/ }).check();
    await page.getByRole("button", { name: "Save permissions" }).click();
    await expect(
      page.getByRole("alert").filter({ hasText: "You cannot give a permission you do not have." }),
    ).toBeVisible();
    await expect(page.getByText(/people have this role|person has this role/)).toBeVisible();
  });

  test("deletes a custom role only with its code typed", async ({ page }) => {
    await open(page, "/platform/roles/new");
    await page.getByLabel("Code").fill("temp_role");
    await page.getByLabel("Name").fill("Temp");
    await page.getByLabel("Level").fill("5");
    await page.getByRole("button", { name: "Create role" }).click();
    await expect(page).toHaveURL(/\/platform\/roles\/temp_role/);
    await open(page, "/platform/roles");
    await page.getByRole("button", { name: "Actions for Temp" }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Delete" })).toBeDisabled();
    await dialog.getByLabel("Type temp_role to confirm").fill("temp_role");
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page.getByText("Role deleted.", { exact: true })).toBeVisible();
  });
});

test.describe("audit log", () => {
  test("filters by security and by date, in the URL", async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/audit");
    await expect(page.getByText("Showing 1 to 25 of 30")).toBeVisible();
    await page.getByRole("combobox", { name: "Security" }).click();
    await page.getByRole("option", { name: "Yes", exact: true }).click();
    await expect(page).toHaveURL(/security=true/);
    await expect(page.getByText("Showing 1 to 10 of 10")).toBeVisible();
    await page.getByLabel("From").fill("2026-11-02");
    await expect(page).toHaveURL(/from=2026-11-02/);
    await page.reload();
    await expect(page.getByRole("button", { name: /Remove the filter Security/ })).toBeVisible();
    await expect(page.getByLabel("From")).toHaveValue("2026-11-02");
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

  test("with one active language, creates, shows, edits and deletes a record in the generated screens", async ({
    page,
    request,
  }) => {
    // With more than one, editing has a tab per language (notification-templates.spec.ts)
    await configureMock(request, { languages: ["en"] });
    await page.setViewportSize({ width: 1440, height: 900 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification");
    await page.getByRole("link", { name: "New notification" }).click();
    await expect(page.getByRole("heading", { name: "New notification", level: 1 })).toBeVisible();

    // The contract requires code, subject and email message: empty fields are refused before the call
    await page.getByRole("button", { name: "Create" }).click();
    await expect(
      page.getByText("It was not saved: fill in or fix the highlighted fields."),
    ).toBeVisible();
    await expect(page.getByText("Fields marked with * are required.")).toBeVisible();

    // A repeated code is refused about its language (409 version_exists), which this form does not show: it goes on top
    await page.getByLabel("Code", { exact: true }).fill("notice_01");
    await page.getByLabel("Subject", { exact: true }).fill("Welcome");
    await page.getByLabel("Email message", { exact: true }).fill("Hello there");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(
      page.getByText("There is already a notification with this code in that language."),
    ).toBeVisible();

    await page.getByLabel("Code", { exact: true }).fill("notice_new");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page).toHaveURL(/\/platform\/notification$/);
    await expect(page.getByText("Showing 1 to 13 of 13")).toBeVisible();

    // Detail: every field of the contract, under its subject
    await open(page, "/platform/notification/13");
    await expect(page.getByRole("heading", { name: "Welcome", level: 1 })).toBeVisible();
    await expect(page.getByText("notice_new", { exact: true }).first()).toBeVisible();
    await expect(page.getByText("Hello there")).toBeVisible();

    // Edit
    await page.getByRole("link", { name: "Edit", exact: true }).click();
    await expect(page.getByLabel("Subject", { exact: true })).toHaveValue("Welcome");
    await page.getByLabel("Subject", { exact: true }).fill("Welcome back");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page).toHaveURL(/\/platform\/notification\/13$/);
    // The new subject is the title of the page now
    await expect(page.getByRole("heading", { name: "Welcome back", level: 1 })).toBeVisible();

    // Delete, asking first: cancelling keeps it, confirming removes it
    await page.getByRole("button", { name: "Delete" }).click();
    const dialog = page.getByRole("dialog", { name: "Delete this record?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(dialog).toBeHidden();
    await page.getByRole("button", { name: "Delete" }).click();
    await dialog.getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\/platform\/notification$/);
    await expect(page.getByText("Showing 1 to 12 of 12")).toBeVisible();
    await expect(page.getByRole("cell", { name: /^Welcome back\b/ })).toHaveCount(0);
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
