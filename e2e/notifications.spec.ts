import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, configureMock, open, resetMock, signIn, useTheme } from "./helpers";

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await page.setViewportSize({ width: 1440, height: 900 });
});

const bell = (page: Page) => page.getByRole("button", { name: /^Notifications/ }).first();

test.describe("the bell", () => {
  test("shows the count with a 9+ cap, the last 10, and marks one and all as read", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification");
    await expect(page.getByTestId("bell-count").first()).toHaveAttribute("data-count", "9+");
    await expect(bell(page)).toHaveAccessibleName("Notifications, 11 unread");
    await bell(page).click();
    const menu = page.getByRole("menu");
    await expect(menu.getByRole("menuitem", { name: /^Bell/ })).toHaveCount(10);
    await expect(menu.getByRole("menuitem", { name: /Bell 3.*unread/ })).toBeVisible();

    // An item without an address is marked read and stays
    await menu.getByRole("menuitem", { name: /Bell 3/ }).click();
    await expect(menu.getByRole("menuitem", { name: /Bell 3.*, read$/ })).toBeVisible();

    await menu.getByRole("menuitem", { name: "Mark all as read" }).click();
    await expect(menu.getByRole("menuitem", { name: "Mark all as read" })).toBeDisabled();
    await expect(page.getByTestId("bell-count")).toHaveCount(0);

    await menu.getByRole("menuitem", { name: "View all" }).click();
    await expect(page).toHaveURL(/\/account\/notifications$/);
    await expect(
      page.getByRole("list", { name: "Your notifications" }).getByRole("listitem"),
    ).toHaveCount(10);
    await expect(page.getByText("Showing 1 to 10 of 14")).toBeVisible();
  });

  test("opens an internal address, and never follows an external one", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification");
    await bell(page).click();
    await page
      .getByRole("menu")
      .getByRole("menuitem", { name: /^Bell 2 / })
      .click();
    await expect(page).toHaveURL(/\/platform\/notification$/);
    await page
      .getByRole("menu")
      .getByRole("menuitem", { name: /^Bell 1 / })
      .click();
    await expect(page).toHaveURL(/\/account\/security$/);
  });

  test("the full list is paginated and has its own empty and read states", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/account/notifications?page=2&size=10");
    await expect(
      page.getByRole("list", { name: "Your notifications" }).getByRole("listitem"),
    ).toHaveCount(4);
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
  });

  for (const theme of THEMES) {
    test(`has no accessibility violations (${theme})`, async ({ page }) => {
      await signIn(page, USERS.superAdmin);
      await open(page, "/account/notifications");
      await useTheme(page, theme);
      await expectNoViolations(page, `notifications page ${theme}`);
      await bell(page).click();
      await expect(page.getByRole("menu").getByRole("menuitem", { name: /^Bell/ })).toHaveCount(10);
      await expectNoViolations(page, `bell open ${theme}`, true);
    });
  }
});

test.describe("notification screens of the 2.1 backend", () => {
  test("sends a test with its channels and explains the rate limit", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification/3");
    const send = page.getByRole("button", { name: "Send me a test" });
    await send.click();
    // exact: the live region that announces the toast holds the same words after a title while it speaks
    await expect(page.getByText("Sent by email and the app", { exact: true })).toBeVisible();
    for (let count = 0; count < 4; count += 1) {
      await expect(send).toBeEnabled();
      await send.click();
    }
    await expect(send).toBeEnabled();
    await send.click();
    await expect(
      page.getByText("Too many tests. Wait a minute and try again.", { exact: true }),
    ).toBeVisible();
  });

  test("a reader cannot send a test", async ({ page }) => {
    await signIn(page, USERS.reader);
    await open(page, "/platform/notification/3");
    // The detail is titled with its subject, as the list shows it
    await expect(page.getByRole("heading", { name: "Subject 3", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Send me a test" })).toHaveCount(0);
  });

  test("a system notification says its text is the original one and cannot be deleted", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    // A notification of the system is said in words: its text is the original one
    await open(page, "/platform/notification");
    await expect(page.getByRole("row", { name: /^Subject 1 / })).toContainText("Original");
    await open(page, "/platform/notification/1");
    await expect(page.getByRole("heading", { name: "Subject 1", level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Delete" })).toHaveCount(0);
    await open(page, "/platform/notification/2");
    await expect(page.getByRole("button", { name: "Delete" })).toBeVisible();
  });

  test("with one language the code is read-only when editing, the type is a select and there are no tabs", async ({
    page,
    request,
  }) => {
    await configureMock(request, { languages: ["en"] });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification/2/edit");
    await expect(page.getByRole("tab")).toHaveCount(0);
    await expect(page.getByLabel("Code", { exact: true })).toHaveCount(0);
    // The name in the code is kept under the technical details, and cannot change
    await expect(page.getByText("notice_02", { exact: true })).toBeHidden();
    await page.locator("summary", { hasText: "Technical details" }).click();
    await expect(page.getByText("notice_02", { exact: true })).toBeVisible();
    const shared = page.getByTestId("template-settings");
    await shared.getByRole("combobox", { name: "What it is about" }).click();
    await expect(page.getByRole("option")).toHaveText([
      "General",
      "Account and company",
      "Security",
      "Payments and plans",
    ]);
    await page.getByRole("option", { name: "Security" }).click();
    await shared.locator("summary", { hasText: "More options" }).click();
    await shared.getByRole("combobox", { name: "Design of the email" }).click();
    await page.getByRole("option", { name: "Confirm account" }).click();
    await shared.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Saved in all the versions", { exact: true })).toBeVisible();
    await page.reload();
    await expect(shared.getByRole("combobox", { name: "What it is about" })).toContainText(
      "Security",
    );
    await shared.locator("summary", { hasText: "More options" }).click();
    await expect(shared.getByRole("combobox", { name: "Design of the email" })).toContainText(
      "Confirm account",
    );
  });

  for (const theme of THEMES) {
    test(`detail and edit of one language have no accessibility violations (${theme})`, async ({
      page,
      request,
    }) => {
      await configureMock(request, { languages: ["en"] });
      await signIn(page, USERS.superAdmin);
      await open(page, "/platform/notification/1");
      await useTheme(page, theme);
      await expectNoViolations(page, `notification detail ${theme}`);
      await open(page, "/platform/notification/1/edit");
      await expectNoViolations(page, `notification edit ${theme}`);
    });
  }
});

test.describe("what happened with the billing", () => {
  test("arrives with the icon of the billing and its button opens the page", async ({
    page,
    request,
  }) => {
    await request.post(`${E2E.mockUrl}/__bell`, { data: { billing: true } });
    await signIn(page, USERS.owner);
    await open(page, "/account/notifications");
    const list = page.getByRole("list", { name: "Your notifications" });
    // The plan paid in advance that is about to end has the same title: what tells them apart is what to do
    const canceled = list
      .getByRole("link", { name: /Your Pro plan ends on January 9/ })
      .filter({ hasText: "Resume the plan" });
    await expect(canceled).toHaveCount(1);
    await expect(canceled.getByTestId("notification-icon")).toHaveAttribute("data-type", "BILLING");
    for (const subject of [
      "Your Pro plan is active",
      "Your plan changed to Agency",
      "Your Pro plan goes on",
      "Your Pro plan ended",
      "We refunded $10.00",
    ])
      await expect(list.getByRole("link", { name: subject })).toBeVisible();

    // The same line in the bell menu
    await bell(page).click();
    await page
      .getByRole("menu")
      .getByRole("menuitem", { name: /Your Pro plan ends on January 9/ })
      .filter({ hasText: "Resume the plan" })
      .click();
    await expect(page).toHaveURL(/\/billing$/);
  });
});
