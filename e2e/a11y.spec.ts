import { expect, test } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  alerts,
  configureMock,
  resetMock,
  signIn,
  submitSignIn,
  useTheme,
  visible,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

for (const theme of THEMES) {
  test.describe(`axe, ${theme} theme`, () => {
    test.beforeEach(async ({ page }) => {
      await useTheme(page, theme);
    });

    test("sign-in and the 2FA step", async ({ page }) => {
      await page.goto("/sign-in");
      await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
      await expectNoViolations(page, "sign-in");
      await submitSignIn(page, USERS.twoFactor);
      await expect(page.getByRole("heading", { name: "Enter your code" })).toBeVisible();
      await expect(page).toHaveTitle(/Enter your code/);
      await expectNoViolations(page, "two-factor");
    });

    test("sign-in with an error", async ({ page }) => {
      await page.goto("/sign-in");
      await submitSignIn(page, USERS.client, "wrong");
      await expect(alerts(page)).toBeVisible();
      await expectNoViolations(page, "sign-in error");
    });

    test("the start page of every area", async ({ page }) => {
      await signIn(page, USERS.superAdmin);
      await expect(page.getByRole("heading", { name: "The platform" })).toBeVisible();
      await expectNoViolations(page, "platform");
      await page.goto("/app");
      await expectNoViolations(page, "workspace");
      await page.goto("/account");
      await expectNoViolations(page, "account");
      await page.context().clearCookies();
      await signIn(page, USERS.owner);
      // The owner lands on the start page; the page of the company is one click away
      await expect(page.getByRole("heading", { name: /^Hello, /, level: 1 })).toBeVisible();
      await expectNoViolations(page, "start page of the owner");
      await page.goto("/org/members");
      await expect(page.getByRole("heading", { name: "Acme Inc.", level: 1 })).toBeVisible();
      await expect(page).toHaveTitle(/Tenshi$/);
      await expectNoViolations(page, "organization");
    });

    test("no access, not found and the error state", async ({ page, request }) => {
      await signIn(page, USERS.client);
      await page.goto("/platform");
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
      await expectNoViolations(page, "no access");
      await page.goto("/app/nothing-here");
      await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
      await expectNoViolations(page, "not found");
      await configureMock(request, { down: true });
      await page.goto("/app");
      await expect(
        page.getByRole("heading", { name: "We could not load this page" }),
      ).toBeVisible();
      await expectNoViolations(page, "error state");
    });

    test("open menus and the command palette", async ({ page }) => {
      await signIn(page, USERS.owner);
      await visible(page, "button", "Menu of Olga Owner").click();
      await expect(page.getByRole("menuitem", { name: "Account" })).toBeVisible();
      await expectNoViolations(page, "user menu", true);
      await page.keyboard.press("Escape");
      await page.keyboard.press("Control+k");
      await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
      await expectNoViolations(page, "command palette", true);
    });

    test("the phone structure and its More sheet", async ({ page }) => {
      await page.setViewportSize({ width: 375, height: 812 });
      await signIn(page, USERS.owner);
      await expectNoViolations(page, "phone");
      await page.getByRole("button", { name: "More" }).click();
      await expect(page.getByRole("dialog", { name: "More" })).toBeVisible();
      await expectNoViolations(page, "phone more sheet", true);
    });
  });
}

test.describe("keyboard", () => {
  test("every control of sign-in is reachable with Tab and shows a visible focus", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    const order: string[] = [];
    for (let step = 0; step < 6; step += 1) {
      await page.keyboard.press("Tab");
      const info = await page.evaluate(() => {
        const element = document.activeElement as HTMLElement;
        const style = getComputedStyle(element);
        return {
          label: element.getAttribute("aria-label") ?? (element.id || element.textContent),
          outline: style.outlineStyle !== "none" && parseFloat(style.outlineWidth) >= 2,
          tag: element.tagName,
        };
      });
      order.push(info.tag);
      expect(info.outline, `focus ring on ${info.tag} ${info.label}`).toBe(true);
    }
    // WebKit does not put links in the Tab order by default, so the fourth stop is the link or the password box
    expect(order.slice(0, 3)).toEqual(["BUTTON", "BUTTON", "INPUT"]);
    expect(["A", "INPUT"]).toContain(order[3]);
  });

  test("the user menu opens with the keyboard and Escape closes it", async ({ page }) => {
    await signIn(page, USERS.client);
    const trigger = visible(page, "button", "Menu of Ana Rojas");
    await trigger.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole("menu")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toBeHidden();
    await expect(trigger).toBeFocused();
  });

  test("a deep link keeps the origin", async ({ page }) => {
    await page.goto("/sign-in");
    expect(page.url().startsWith(E2E.webOrigin)).toBe(true);
  });
});
