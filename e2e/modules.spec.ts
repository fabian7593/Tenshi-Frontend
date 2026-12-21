import { expect, test } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, overflow, resetMock, signIn } from "./helpers";

/** Spec 130, step 1: the modules of the application, read only, for the super admin (Operations, Modules). */
test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await request.post(`${E2E.mockUrl}/__modules`, { data: { on: true } });
});

test.describe("the modules of the application (spec 130, step 1)", () => {
  test("the super admin sees which parts are on and off, in words, and cannot change them", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform");
    const operations = page.locator('[data-nav-group="platform.operations"]');
    await expect(operations.getByRole("link", { name: "Modules" })).toBeVisible();
    await operations.getByRole("link", { name: "Modules" }).click();
    await expect(page).toHaveURL(/\/platform\/modules$/);
    await expect(page.getByRole("heading", { name: "Modules", level: 1 })).toBeVisible();
    await expect(page.getByText(/This list is read only/)).toBeVisible();

    const on = page.getByRole("region", { name: /^On \(/ });
    const off = page.getByRole("region", { name: /^Off \(/ });
    await expect(on.locator('[data-module="webhooks"]')).toContainText("Webhooks");
    await expect(on.locator('[data-module="webhooks"]')).toContainText("Needs: Background tasks");
    await expect(on.locator('[data-module="users"]')).toContainText("Always on");
    await expect(on.locator('[data-module="schedules"]')).toContainText("On after a restart");
    await expect(off.locator('[data-module="mcp"]')).toContainText("Its data is kept");
    await expect(off.locator('[data-module="organizations"]')).toContainText("Not used here");
    // A module of the app itself, without texts in the web: its own description
    await expect(off.locator('[data-module="orders"]')).toContainText("The orders of the shop");
    // Nothing to switch here
    await expect(page.getByRole("switch")).toHaveCount(0);
    await expect(page.getByRole("checkbox")).toHaveCount(0);
    await expectNoViolations(page, "the modules");
    await page.setViewportSize({ width: 375, height: 812 });
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  test("the admin of a company does not have it, and its page stays closed", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/platform/modules");
    await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
  });
});
