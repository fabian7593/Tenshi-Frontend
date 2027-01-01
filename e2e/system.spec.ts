import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** Phase 4, step 7 (spec 130): the Logs, Cache and Feature flags screens of the super admin. */
interface Kept {
  on: boolean;
  cleared: string[];
}
const systemMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__system`, { data })).json() as Promise<Kept>;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await systemMock(request, { on: true });
});

test.describe("the logs (phase 4)", () => {
  test("search by level, text and person, with the technical details folded", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/logs");
    await expect(page.getByRole("heading", { level: 1, name: "Logs" })).toBeVisible();
    // The table and the cards of a phone are both in the page: only the one on screen counts
    await expect(
      page.getByText("The payment provider did not answer").filter({ visible: true }),
    ).toBeVisible();
    await expect(page.getByText("The server started").filter({ visible: true })).toBeVisible();
    await expectNoViolations(page, "the logs");

    await open(page, "/platform/logs?level=warning");
    await expect(page.getByText("Wrong password").filter({ visible: true })).toBeVisible();
    await expect(page.getByText("The server started")).toHaveCount(0);

    await open(page, "/platform/logs?person=olga");
    await expect(page.getByText("Wrong password").filter({ visible: true })).toBeVisible();
    await expect(page.getByText("Too many requests from one address")).toHaveCount(0);

    await open(page, "/platform/logs?q=payment");
    await page
      .getByRole("button", { name: "Actions for The payment provider did not answer" })
      .click();
    await page.getByRole("menuitem", { name: "See details" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("The payment provider did not answer")).toBeVisible();
    await expect(sheet.getByText("PaymentController")).toBeHidden();
    await sheet.getByRole("button", { name: "Technical details" }).click();
    await expect(sheet.getByText("PaymentController")).toBeVisible();
  });

  test("dates outside every line say so", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/logs?from=2027-01-01");
    // A search that finds nothing says so, with a button to clear it
    await expect(page.getByRole("heading", { name: "No results" })).toBeVisible();
  });
});

test.describe("the cache (phase 4)", () => {
  test("plain names, and Clear says what will be slower before it clears", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/cache");
    const list = page.getByTestId("cache-list");
    // The name, not the hidden words of its Clear button
    await expect(list.getByText("AI answers").first()).toBeVisible();
    await expect(list.getByText("Other: orders").first()).toBeVisible();
    await expect(list.getByText("In the memory of this server.", { exact: false })).toBeVisible();
    await expectNoViolations(page, "the cache");

    await list.locator('[data-part="permissions"]').getByRole("button", { name: /Clear/ }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("Clear Roles and permissions?")).toBeVisible();
    await expect(
      dialog.getByText("each page reads the permissions of the person again", { exact: false }),
    ).toBeVisible();
    await dialog.getByRole("button", { name: "Clear" }).click();
    await expect(page.getByText("Roles and permissions cleared").first()).toBeVisible();
    expect((await systemMock(request)).cleared).toEqual(["permissions"]);
  });
});

test.describe("the feature flags (phase 4)", () => {
  test("read only, each one in words, and where they change", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/flags");
    await expect(
      page.getByText(
        "Here you only look. To change who gets a feature, ask the person who maintains the app: it changes in the configuration of the project.",
      ),
    ).toBeVisible();
    const list = page.getByTestId("flag-list");
    // What only a plan gives is chosen in the editor of the plan, not here
    await expect(list.locator('[data-flag="weekly_reports"]')).toHaveCount(0);
    await expect(list.locator('[data-flag="dark_mode"]')).toContainText("On for everyone.");
    await expect(list.locator('[data-flag="beta_import"]')).toContainText("Off for everyone.");
    await expect(list.locator('[data-flag="new_dashboard"]')).toContainText(
      "the role Administrator, 2 people chosen by hand, or 20 % of people",
    );
    await expect(list.getByRole("switch")).toHaveCount(0);
    await expectNoViolations(page, "the feature flags");
  });
});

test.describe("what a company admin sees (phase 4)", () => {
  test("never the logs, the cache nor the flags of the platform", async ({ page }) => {
    await signIn(page, USERS.owner);
    for (const name of ["Logs", "Cache", "Feature flags"])
      await expect(page.getByRole("link", { name, exact: true })).toHaveCount(0);
    for (const path of ["/platform/logs", "/platform/cache", "/platform/flags"]) {
      await open(page, path);
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
    }
  });
});
