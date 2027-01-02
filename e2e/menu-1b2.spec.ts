import { expect, test } from "@playwright/test";
import { USERS, alerts, configureMock, emailTokens, open, resetMock, signIn } from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";
import { phrase } from "./project";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("sidebar", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("icons keep their height when the menu collapses, show a tooltip", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
    const links = page.locator("aside nav a");
    const count = await links.count();
    expect(count).toBeGreaterThan(2);
    const tops = async () => {
      const result: number[] = [];
      for (let index = 0; index < count; index += 1) {
        const box = await links.nth(index).boundingBox();
        result.push(box?.y ?? -1);
      }
      return result;
    };
    const opened = await tops();
    await page.getByRole("button", { name: "Collapse the menu" }).click();
    await expect(page.locator("aside[data-collapsed]")).toBeVisible();
    await expect(page.locator("aside [data-nav-separator]").first()).toBeVisible();
    const collapsed = await tops();
    collapsed.forEach((y, index) => {
      expect(Math.abs(y - (opened[index] ?? 0))).toBeLessThanOrEqual(1);
    });
    await links.first().hover();
    await expect(page.getByRole("tooltip")).toBeVisible();
    await page.mouse.move(700, 500);
    await links.nth(1).focus();
    await expect(page.getByRole("tooltip")).toBeVisible();
  });

  test("the sidebar has no sign out: it lives in the user menu only", async ({ page }) => {
    await signIn(page, USERS.client);
    await expect(page.locator("aside").getByText("Sign out")).toHaveCount(0);
    await expect(page.locator("aside").getByRole("button", { name: /sign out/i })).toHaveCount(0);
    await page.getByRole("button", { name: /^Menu of/ }).click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test.describe("sidebar scroll (1b.3)", () => {
  test.use({ viewport: { width: 1280, height: 600 } });

  test("only the list scrolls, logo and footer stay put, no scrollbar, the page does not move", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
    const aside = page.locator("aside");
    const list = aside.locator("[data-vscroll]");
    const logo = aside.locator("a").first();
    const toggle = aside.getByRole("button", { name: "Collapse the menu" });
    // The menu is the height of the window and sticks to the top
    const box = await aside.boundingBox();
    expect(Math.round(box?.height ?? 0)).toBe(600);
    expect(Math.round(box?.y ?? -1)).toBe(0);
    // Make the list overflow (a very low window): the menu itself never scrolls
    await page.setViewportSize({ width: 1280, height: 330 });
    await expect
      .poll(() => list.evaluate((el) => el.scrollHeight > el.clientHeight + 1))
      .toBe(true);
    expect(await aside.evaluate((el) => el.scrollHeight <= el.clientHeight)).toBe(true);
    // No scrollbar line
    expect(await list.evaluate((el) => el.getBoundingClientRect().width - el.clientWidth)).toBe(0);
    expect(await list.evaluate((el) => getComputedStyle(el).scrollbarWidth)).toBe("none");
    const logoBefore = await logo.boundingBox();
    const toggleBefore = await toggle.boundingBox();
    const pageBefore = await page.evaluate(() => window.scrollY);
    await page.mouse.move(100, 150);
    await page.mouse.wheel(0, 600);
    await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeGreaterThan(0);
    // The fade shows that there was more content
    await expect(list).toHaveAttribute("data-scrollable", "true");
    expect(await page.evaluate(() => window.scrollY)).toBe(pageBefore);
    expect(await logo.boundingBox()).toEqual(logoBefore);
    expect(await toggle.boundingBox()).toEqual(toggleBefore);
    // Even at the end of the list the wheel does not pass to the page
    await page.mouse.wheel(0, 3000);
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => window.scrollY)).toBe(pageBefore);
    // The menu does not travel with the page
    await page.mouse.move(800, 200);
    await page.mouse.wheel(0, 500);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(0);
    expect(Math.round((await aside.boundingBox())?.y ?? -1)).toBe(0);
  });
});

test.describe("tablet drawer scroll (1b.3)", () => {
  test.use({ viewport: { width: 800, height: 330 } });

  test("the drawer list scrolls alone, with no sign out and no scrollbar", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await page.getByRole("button", { name: "Open the menu" }).click();
    const drawer = page.getByRole("dialog");
    const list = drawer.locator("[data-vscroll]");
    await expect(list).toBeVisible();
    await expect
      .poll(() => list.evaluate((el) => el.scrollHeight > el.clientHeight + 1))
      .toBe(true);
    expect(await list.evaluate((el) => el.getBoundingClientRect().width - el.clientWidth)).toBe(0);
    expect(await drawer.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true);
    await expect(drawer.getByRole("button", { name: /sign out/i })).toHaveCount(0);
  });
});

test.describe("breadcrumb", () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test("shows Area, Section and the name of the page, with links except the last", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
    const nav = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(nav.getByRole("link", { name: "Platform" })).toHaveAttribute("href", "/platform");
    await expect(nav.getByText("Users")).toHaveAttribute("aria-current", "page");
    await page.getByRole("table", { name: "Users" }).getByRole("link").first().click();
    await expect(page).toHaveURL(/\/platform\/users\/[^/]+$/);
    const name = (await page.getByRole("heading", { level: 1 }).textContent()) ?? "";
    await expect(nav.locator("ol").getByRole("link", { name: "Users" })).toHaveAttribute(
      "href",
      "/platform/users",
    );
    await expect(nav.locator("ol").getByText(name.trim())).toHaveAttribute("aria-current", "page");
  });

  test("account pages end with the tab", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/security");
    const nav = page.getByRole("navigation", { name: "Breadcrumb" });
    await expect(nav.getByText("Security")).toHaveAttribute("aria-current", "page");
  });
});

test.describe("breadcrumb on a phone", () => {
  test.use({ viewport: { width: 390, height: 800 } });

  test("only a link back to the parent", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users/new");
    const back = page.getByTestId("breadcrumb-back");
    await expect(back).toBeVisible();
    await expect(back).toContainText("Back to Users");
    await expect(page.getByRole("navigation", { name: "Breadcrumb" }).locator("ol")).toBeHidden();
  });

  test("Sign out is in the user menu of the More sheet, not as a loose button", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await page.getByRole("button", { name: "More" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: /sign out/i })).toHaveCount(0);
    await sheet.getByRole("button", { name: /^Menu of/ }).click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in/);
  });
});

test.describe("clear sign-in messages", () => {
  test("a wrong password and an unknown account say the same thing", async ({ page }) => {
    await open(page, "/sign-in");
    await page.getByLabel("Email", { exact: true }).fill(USERS.client);
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alerts(page)).toContainText("Email or password incorrect");
    await page.getByLabel("Email", { exact: true }).fill("nobody@example.com");
    await page.getByLabel("Password", { exact: true }).fill("not-the-password");
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alerts(page)).toContainText("Email or password incorrect");
  });

  test("an unconfirmed account is told to confirm and can resend the email", async ({
    page,
    request,
  }) => {
    await open(page, "/sign-in");
    await page.getByLabel("Email", { exact: true }).fill("unconfirmed.client@example.com");
    await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alerts(page)).toContainText("Confirm your email to sign in");
    await page.getByRole("button", { name: "Resend the confirmation email" }).click();
    await expect(page.getByText(/If that account is waiting to be confirmed/)).toBeVisible();
    expect((await emailTokens(request)).resends).toContain("unconfirmed.client@example.com");
  });

  test("a locked account counts down and a suspended one says so", async ({ page }) => {
    await open(page, "/sign-in");
    await page.getByLabel("Email", { exact: true }).fill("locked.client@example.com");
    await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alerts(page)).toContainText(/Try again in 0:0\d/);
    await page.getByLabel("Email", { exact: true }).fill("suspended.client@example.com");
    await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(alerts(page)).toContainText("This account is suspended");
  });

  test("the check-your-email screen after registering can resend too", async ({
    page,
    request,
  }) => {
    await open(page, "/register");
    await page.getByLabel("First name", { exact: true }).fill("Nina");
    await page.getByLabel("Last name", { exact: true }).fill("Nuevo");
    await page.getByLabel("Email", { exact: true }).fill("nina@example.com");
    await page.getByLabel("Password", { exact: true }).fill("Tr0ub4dor&3-horse");
    await page.getByRole("button", { name: "Create account" }).click();
    await page.getByRole("button", { name: "Resend the confirmation email" }).click();
    await expect(page.getByText(/If that account is waiting to be confirmed/)).toBeVisible();
    expect((await emailTokens(request)).resends).toContain("nina@example.com");
  });
});

test.describe("account 1b.2", () => {
  test("changing the email asks for the password, waits for the link and the link finishes it", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/account");
    // The change of email is a rare option: it opens with its button
    await page.getByRole("button", { name: "Change the email" }).click();
    await page.getByLabel("New email", { exact: true }).fill("ana.new@example.com");
    await page.getByLabel("Current password", { exact: true }).last().fill("wrong-password");
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page.getByText("The current password is not correct.")).toBeVisible();
    await page.getByLabel("Current password", { exact: true }).last().fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page.getByTestId("pending-email")).toContainText(
      "We sent a link to ana.new@example.com.",
    );
    await open(page, "/account");
    await expect(page.getByTestId("pending-email")).toContainText("ana.new@example.com");
    const token = (await emailTokens(request)).emailChange;
    expect(token).not.toBeNull();
    await open(page, `/confirm-email/${token}`);
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByText("Your email changed. Sign in with the new address.")).toBeVisible();
    await open(page, `/confirm-email/${token}`);
    await expect(page.getByRole("heading", { name: "This link does not work" })).toBeVisible();
  });

  test("an email in use is refused beside its field", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account");
    // The change of email is a rare option: it opens with its button
    await page.getByRole("button", { name: "Change the email" }).click();
    await page.getByLabel("New email", { exact: true }).fill(USERS.admin);
    await page.getByLabel("Current password", { exact: true }).last().fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Send the link" }).click();
    await expect(page.getByText("That email is already in use.")).toBeVisible();
  });

  test("sessions explain a limit of one, and of N", async ({ page, request }) => {
    await configureMock(request, { maxSessions: 1 });
    await signIn(page, USERS.client);
    await open(page, "/account/sessions");
    await expect(page.getByTestId("session-limit")).toContainText(
      "only one session: when you sign in somewhere else, this one is closed",
    );
    await configureMock(request, { maxSessions: 3 });
    await page.reload();
    await expect(page.getByTestId("session-limit")).toContainText("up to 3 sessions");
  });

  test("the news switch saves and is remembered", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/preferences");
    const toggle = page.getByRole("switch", { name: phrase("account", "account.news.label") });
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await toggle.click();
    await expect(page.getByText("You will not receive news.", { exact: true })).toBeVisible();
    await page.reload();
    await expect(
      page.getByRole("switch", { name: phrase("account", "account.news.label") }),
    ).toHaveAttribute("aria-checked", "false");
  });

  test("the link of a news email unsubscribes and subscribes again, with no sign-in", async ({
    page,
    request,
  }) => {
    const token = (await emailTokens(request)).unsubscribe;
    await open(page, `/unsubscribe/${token}`);
    await expect(page.getByRole("heading", { name: "You receive our news" })).toBeVisible();
    await page.getByRole("button", { name: "Unsubscribe" }).click();
    await expect(page.getByRole("heading", { name: "You will not get news" })).toBeVisible();
    await page.getByRole("button", { name: "Subscribe again" }).click();
    await expect(page.getByRole("heading", { name: "You receive our news" })).toBeVisible();
    await open(page, "/unsubscribe/not-a-valid-token-xx");
    await expect(page.getByRole("heading", { name: "This link does not work" })).toBeVisible();
  });
});
