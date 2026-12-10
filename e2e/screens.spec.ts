import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { THEMES, USERS, emailTokens, open, resetMock, signIn, useTheme } from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";

/** Every screen of phase 1b: axe in both themes, and no page-level horizontal scroll at the tested widths. */
test.beforeEach(async ({ request }) => {
  test.setTimeout(180_000);
  await resetMock(request);
});

const SIGNED_IN = [
  "/account",
  "/account/security",
  "/account/sessions",
  "/account/preferences",
  "/account/privacy",
  "/platform/users",
  "/platform/users?role_code=admin&sort=email&order=asc",
  "/platform/users/m-sam.super@example.com",
  "/platform/users/new",
  "/platform/roles",
  "/platform/roles/admin",
  "/platform/roles/new",
  "/platform/audit",
  "/platform/notification",
  "/platform/notification/new",
  "/platform/notification/1",
  "/platform/notification/1/edit",
];

async function publicPages(
  page: Page,
  request: Parameters<typeof emailTokens>[0],
): Promise<string[]> {
  await page.request.post(`http://127.0.0.1:4010/auth/register`, {
    headers: { "x-api-key": (await import("./env")).E2E.apiKey },
    data: { first_name: "A", last_name: "B", email: "ab@example.com", password: TEST_PASSWORD },
  });
  await page.request.post(`http://127.0.0.1:4010/forgot_password`, {
    headers: { "x-api-key": (await import("./env")).E2E.apiKey },
    data: { email: USERS.client },
  });
  const { register, forgot } = await emailTokens(request);
  return [
    "/register",
    "/forgot-password",
    `/reset-password/${forgot ?? ""}`,
    `/confirm/${register ?? ""}`,
    "/confirm/expired-token-0000",
  ];
}

for (const theme of THEMES) {
  test.describe(`axe on the screens of 1b, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
      await page.setViewportSize({ width: 1440, height: 900 });
    });

    test("public screens", async ({ page, request }) => {
      for (const path of await publicPages(page, request)) {
        await open(page, path);
        await expectNoViolations(page, path);
      }
    });

    test("account and platform screens", async ({ page }) => {
      await signIn(page, USERS.superAdmin);
      await useTheme(page, theme);
      for (const path of SIGNED_IN) {
        await open(page, path);
        await expect(page.locator("h1").first()).toBeVisible();
        await expectNoViolations(page, path);
      }
    });

    test("the dialogs of 1b", async ({ page }) => {
      await signIn(page, USERS.superAdmin);
      await useTheme(page, theme);
      await open(page, "/platform/users?q=persona02");
      await page.getByRole("button", { name: /Actions for/ }).click();
      await page.getByRole("menuitem", { name: "Delete" }).click();
      await expect(page.getByRole("dialog", { name: "Delete this user?" })).toBeVisible();
      await expectNoViolations(page, "delete user dialog", true);
      await page.keyboard.press("Escape");
      await open(page, "/platform/notification/2");
      await page.getByRole("button", { name: "Delete" }).click();
      await expect(
        page.getByRole("dialog", { name: "Delete the whole notification?" }),
      ).toBeVisible();
      await expectNoViolations(page, "delete notification dialog", true);
      await page.keyboard.press("Escape");
      await open(page, "/account/privacy");
      await page.getByRole("button", { name: "Delete my account" }).click();
      await expectNoViolations(page, "delete account dialog", true);
      await page.keyboard.press("Escape");
      await open(page, "/account/security");
      await page.getByRole("button", { name: "Turn on" }).click();
      await page.getByRole("button", { name: "Continue" }).click();
      await expect(page.getByRole("img", { name: /QR code/ })).toBeVisible();
      await expectNoViolations(page, "2FA setup");
    });

    test("the phone cards of the users table", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await signIn(page, USERS.superAdmin);
      await useTheme(page, theme);
      await open(page, "/platform/users");
      await expectNoViolations(page, "users on a phone");
    });
  });
}

const WIDTHS = [320, 375, 768, 1024, 1440, 1920, 2560];
const pageOverflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const width of WIDTHS) {
  test(`1b screens at ${width} px: no horizontal scroll, the table becomes cards under 768 px`, async ({
    page,
    request,
  }) => {
    await page.setViewportSize({ width, height: width < 768 ? 800 : 900 });
    for (const path of await publicPages(page, request)) {
      await open(page, path);
      expect(await pageOverflow(page), path).toBeLessThanOrEqual(0);
    }
    await signIn(page, USERS.superAdmin);
    for (const path of SIGNED_IN) {
      await open(page, path);
      await expect(page.locator("h1").first()).toBeVisible();
      expect(await pageOverflow(page), path).toBeLessThanOrEqual(0);
    }
    await open(page, "/platform/users");
    if (width < 768) {
      await expect(page.getByRole("table")).toBeHidden();
      await expect(page.getByRole("list", { name: "Users" }).locator("visible=true")).toBeVisible();
    } else {
      await expect(page.getByRole("table", { name: "Users" })).toBeVisible();
      // Low-priority columns hide before anything scrolls
      if (width < 1024)
        await expect(page.getByRole("columnheader", { name: "Language" })).toBeHidden();
    }
    const phoneTouch = width < 768;
    if (phoneTouch) {
      for (const button of await page
        .getByRole("button", { name: /Actions for/ })
        .locator("visible=true")
        .all()) {
        expect((await button.boundingBox())?.height ?? 0).toBeGreaterThanOrEqual(44);
      }
    }
  });
}
