import { expect, test } from "@playwright/test";
import { E2E } from "./env";
import {
  USERS,
  alerts,
  clickInMenu,
  inLanguage,
  openAccountMenu,
  configureMock,
  mockCalls,
  resetMock,
  signIn,
  submitSignIn,
  visible,
} from "./helpers";
import { TEST_CODE, TEST_RECOVERY_CODE } from "./mock-backend/users";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("sign-in", () => {
  test("lands on the area that fits the role and sets one httpOnly SameSite=Lax cookie", async ({
    page,
    context,
  }) => {
    // The Set-Cookie header is the source of truth (some browsers report SameSite of cookies in their own way)
    const setCookies: string[] = [];
    page.on("response", (response) => {
      response.headerValues("set-cookie").then(
        (values) => setCookies.push(...values),
        // A response that was still on its way when the page closed: what the test needs was already read by then
        () => undefined,
      );
    });
    const sessionCookie = () =>
      setCookies.find(
        (line) => line.startsWith("tenshi_session=") && !line.startsWith("tenshi_session=;"),
      );
    for (const [email, area] of [
      [USERS.client, "/app"],
      [USERS.superAdmin, "/platform"],
      // The owner lands on the start page too, where the step that is missing waits
      [USERS.owner, "/app"],
    ] as const) {
      setCookies.length = 0;
      await signIn(page, email);
      await expect(page).toHaveURL(new RegExp(`${area}$`));
      await expect.poll(sessionCookie, "the sign-in sets the session cookie").toBeDefined();
      const session = sessionCookie();
      expect(session).toMatch(/HttpOnly/i);
      expect(session).toMatch(/SameSite=lax/i);
      expect(session).toMatch(/Path=\//i);
      expect(
        (await context.cookies()).filter((entry) => entry.name === "tenshi_session"),
      ).toHaveLength(1);
      await context.clearCookies();
    }
  });
  test("wrong credentials and unknown accounts get the same message and keep the email", async ({
    page,
  }) => {
    const messages: string[] = [];
    for (const email of [USERS.client, "nobody@example.com"]) {
      await page.goto("/sign-in");
      await submitSignIn(page, email, "wrong-password");
      const alert = alerts(page);
      await expect(alert).toContainText("Email or password incorrect");
      messages.push((await alert.textContent()) ?? "");
      await expect(page.getByLabel("Email", { exact: true })).toHaveValue(email);
      await expect(page.getByLabel("Password", { exact: true })).toHaveValue("");
    }
    expect(messages[0]).toBe(messages[1]);
  });

  test("asks for the 2FA code, shows its own message for a wrong one and signs in with a valid one", async ({
    page,
  }) => {
    await page.goto("/sign-in");
    await submitSignIn(page, USERS.twoFactor);
    await expect(page).toHaveURL(/\/two-factor$/);
    const digits = page.getByRole("group", { name: "Verification code" });
    for (let attempt = 0; attempt < 3; attempt += 1) {
      await digits.getByRole("textbox").first().click();
      await page.keyboard.type("000000");
      await page.getByRole("button", { name: "Verify" }).click();
      await expect(alerts(page)).toContainText("not right or has expired");
    }
    await digits.getByRole("textbox").first().click();
    await page.keyboard.type(TEST_CODE);
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test("accepts a recovery code", async ({ page }) => {
    await page.goto("/sign-in");
    await submitSignIn(page, USERS.twoFactor);
    await page.getByRole("button", { name: "Use a recovery code" }).click();
    await page.getByLabel("Recovery code", { exact: true }).fill(TEST_RECOVERY_CODE);
    await page.getByRole("button", { name: "Verify" }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test("the 2FA page without a pending challenge goes back to sign-in", async ({ page }) => {
    await page.goto("/two-factor");
    await expect(page).toHaveURL(/\/sign-in\?expired=1$/);
    await expect(alerts(page)).toContainText("took too long");
  });

  test("returns to the page asked for, and ignores an external return path", async ({ page }) => {
    await page.goto("/account");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Faccount$/);
    await submitSignIn(page, USERS.client);
    await expect(page).toHaveURL(/\/account$/);

    await page.context().clearCookies();
    await page.goto("/sign-in?returnTo=https%3A%2F%2Fevil.example.com%2F");
    await submitSignIn(page, USERS.client);
    await expect(page).toHaveURL(new RegExp(`^${E2E.webOrigin}/app$`));
  });

  test("an unavailable backend shows an error, not a blank page", async ({ page, request }) => {
    await configureMock(request, { down: true });
    await page.goto("/sign-in");
    await submitSignIn(page, USERS.client);
    await expect(alerts(page)).toContainText("not answering");
  });
});

test.describe("security", () => {
  test("the CSP nonce changes on every request and the headers are present", async ({
    request,
  }) => {
    const nonces = new Set<string>();
    for (let index = 0; index < 3; index += 1) {
      const response = await request.get("/sign-in");
      const csp = response.headers()["content-security-policy"] ?? "";
      nonces.add(/'nonce-([^']+)'/.exec(csp)?.[1] ?? "");
      expect(response.headers()["x-content-type-options"]).toBe("nosniff");
      expect(response.headers()["x-frame-options"]).toBe("DENY");
      expect(response.headers()["x-powered-by"]).toBeUndefined();
    }
    expect(nonces.size).toBe(3);
  });

  test("forwards the visitor IP counted from the right, never one written by the client", async ({
    page,
    request,
  }) => {
    await page.context().setExtraHTTPHeaders({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    await page.goto("/sign-in");
    await submitSignIn(page, USERS.client);
    await expect(page).toHaveURL(/\/app$/);
    const login = (await mockCalls(request)).find((call) => call.path === "/auth/login");
    expect(login?.forwardedFor).toBe("203.0.113.9");
  });
});

test.describe("session", () => {
  test("renews the access token on navigation, once for two tabs at the same time, with or without rotation", async ({
    page,
    context,
    request,
  }) => {
    const refreshCount = async () =>
      (await mockCalls(request)).filter((call) => call.path === "/auth/refresh_token").length;
    test.setTimeout(60_000);
    for (const rotate of [true, false]) {
      await resetMock(request);
      await context.clearCookies();
      // The token lives 70 s: after 11 s it has less than the 60 s threshold left, so the next navigation renews it
      await configureMock(request, { accessTtl: 70, rotate });
      await signIn(page, USERS.client);
      const second = await context.newPage();
      await page.goto("/app");
      await second.goto("/app");
      const before = await refreshCount();
      expect(before).toBe(0);
      await page.waitForTimeout(11_000);
      await Promise.all([page.goto("/account"), second.goto("/account")]);
      await expect(page).toHaveURL(/\/account$/);
      await expect(second).toHaveURL(/\/account$/);
      // Two tabs with the same token made one call
      expect(await refreshCount()).toBe(1);
      await second.close();
    }
  });
  test("a refused renewal ends the session and returns to the page after signing in again", async ({
    page,
    request,
  }) => {
    await configureMock(request, { accessTtl: 30 });
    await signIn(page, USERS.client);
    await page.waitForLoadState("networkidle");
    await request.post(`${E2E.mockUrl}/__reset`); // the backend forgets the session
    await page.goto("/account");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Faccount$/);
    await submitSignIn(page, USERS.client);
    await expect(page).toHaveURL(/\/account$/);
  });

  test("shows the error state with Try again when the backend does not answer", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    await configureMock(request, { down: true });
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: "We could not load this page" })).toBeVisible();
    await configureMock(request, { down: false });
    await page.getByRole("button", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { name: /^Hello, / })).toBeVisible();
  });
});

test.describe("menu and access", () => {
  test("a client sees the workspace and the account, and a hidden area shows no access", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    const menu = page.getByRole("navigation", { name: "Main menu" }).and(page.locator(":visible"));
    const entries = (await menu.getByRole("link").allTextContents()).map((text) => text.trim());
    expect(entries).toEqual(expect.arrayContaining(["Home", "Account"]));
    expect(entries).not.toContain("Overview");
    expect(entries).not.toContain("Company");
    await page.goto("/platform");
    await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
    // A single-company app has no company area at all
    const response = await page.goto("/org");
    expect(response?.status()).toBe(404);
  });

  test("the super admin sees the platform and the owner sees the organization with a switcher", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await expect(page.getByRole("heading", { name: "The platform" })).toBeVisible();
    await page.context().clearCookies();
    await signIn(page, USERS.owner);
    // The owner lands on the start page; the button on top says the company
    await expect(page.getByRole("heading", { name: /^Hello, /, level: 1 })).toBeVisible();
    await visible(page, "button", "Company: Acme Inc.").click();
    await expect(page.getByRole("menuitemradio", { name: /Globex/ })).toBeVisible();
    await page.getByRole("menuitemradio", { name: /Globex/ }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test("an unknown path shows the not found page", async ({ page }) => {
    await signIn(page, USERS.client);
    const response = await page.goto("/app/nothing-here");
    expect(response?.status()).toBe(404);
    await expect(page.getByRole("heading", { name: "Page not found" })).toBeVisible();
  });

  test("the command palette lists the screens and navigates with the keyboard", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await page.keyboard.press("Control+k");
    const dialog = page.getByRole("dialog", { name: "Command palette" });
    await expect(dialog).toBeVisible();
    // Home, Subscription, Credits, Company and its tabs (Members, Invitations, Company settings), Account and its sections
    // (Security, Sessions, Companies, Notifications, Preferences, Privacy), Sign out
    await expect(dialog.getByRole("option")).toHaveCount(15);
    await page.keyboard.type("account");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/account$/);
  });
});

test.describe("sign out", () => {
  test("sign out calls the backend and clears the cookie", async ({ page, context, request }) => {
    await signIn(page, USERS.client);
    await visible(page, "button", "Menu of Ana Rojas").click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    expect((await mockCalls(request)).some((call) => call.path === "/auth/logout")).toBe(true);
    expect(
      (await context.cookies()).some(
        (entry) => entry.name === "tenshi_session" && entry.value !== "",
      ),
    ).toBe(false);
    await page.goto("/app");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=%2Fapp$/);
  });

  test("sign out everywhere asks first and then calls logout_all", async ({ page, request }) => {
    await signIn(page, USERS.client);
    await visible(page, "button", "Menu of Ana Rojas").click();
    await page.getByRole("menuitem", { name: "Sign out everywhere" }).click();
    const dialog = page.getByRole("dialog", { name: "Sign out of every device?" });
    await expect(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Sign out everywhere" }).click();
    await expect(page).toHaveURL(/\/sign-in$/);
    expect((await mockCalls(request)).some((call) => call.path === "/auth/logout_all")).toBe(true);
  });
});

test.describe("theme and language", () => {
  test("the language changes without a full reload and survives a new sign-in", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    await page.evaluate(() => {
      (window as unknown as { marker: number }).marker = 1;
    });
    await inLanguage(page, "Español", "es");
    await expect(page.getByRole("heading", { name: /^Hola, / })).toBeVisible();
    expect(await page.evaluate(() => (window as unknown as { marker?: number }).marker)).toBe(1);
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect
      .poll(async () =>
        (await mockCalls(request)).some(
          (call) => call.method === "PUT" && call.path === "/me/preferences",
        ),
      )
      .toBe(true);

    await page.context().clearCookies();
    await page.goto("/sign-in");
    await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
    await submitSignIn(page, USERS.client);
    await expect(page.getByRole("heading", { name: /^Hola, / })).toBeVisible();
  });

  test("the theme changes at once and survives a new sign-in", async ({ page, request }) => {
    await signIn(page, USERS.client);
    // In the account menu by default (LAYOUT.TOPBAR.THEME)
    await openAccountMenu(page);
    await page.getByTestId("menu-theme").click();
    await clickInMenu(page, page.getByRole("menuitemradio", { name: "Light" }));
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
    await expect
      .poll(async () =>
        (await mockCalls(request)).some(
          (call) => call.method === "PUT" && call.path === "/me/preferences",
        ),
      )
      .toBe(true);
    await page.context().clearCookies();
    await signIn(page, USERS.client);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  });
});
