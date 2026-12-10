import { expect, type APIRequestContext, type Page } from "@playwright/test";
import { E2E } from "./env";
import type { CallRecord, MockConfig } from "./mock-backend/server";
import { TEST_PASSWORD } from "./mock-backend/users";

export const USERS = {
  client: "ana.client@example.com",
  superAdmin: "sam.super@example.com",
  admin: "adam.admin@example.com",
  owner: "olga.owner@example.com",
  reader: "rita.reader@example.com",
  twoFactor: "tessa.twofactor@example.com",
} as const;

export async function resetMock(request: APIRequestContext): Promise<void> {
  await request.post(`${E2E.mockUrl}/__reset`);
}

export async function configureMock(
  request: APIRequestContext,
  config: Partial<MockConfig>,
): Promise<void> {
  await request.post(`${E2E.mockUrl}/__config`, { data: config });
}

export async function mockCalls(request: APIRequestContext): Promise<CallRecord[]> {
  return (await request.get(`${E2E.mockUrl}/__calls`)).json() as Promise<CallRecord[]>;
}

/** Fills the sign-in form (English interface) and submits it. */
export async function submitSignIn(
  page: Page,
  email: string,
  password = TEST_PASSWORD,
): Promise<void> {
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

export async function signIn(page: Page, email: string, path = "/sign-in"): Promise<void> {
  // Signing in writes the theme of the account ("system"): a theme a test chose before (useTheme) is put back after it
  const chosen = (await page.context().cookies(E2E.webOrigin)).find(
    (cookie) => cookie.name === "tenshi_theme",
  )?.value;
  await page.goto(path);
  await submitSignIn(page, email);
  await expect(page).not.toHaveURL(/\/sign-in/);
  // After a client-side redirect the title arrives a moment later
  await expect(page).toHaveTitle(/\S/);
  if (chosen === "dark" || chosen === "light") {
    await page.context().addCookies([{ name: "tenshi_theme", value: chosen, url: E2E.webOrigin }]);
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("data-theme", chosen);
  }
}

/** The visible one of the controls that the shell draws once per layout (phone, tablet and computer). */
export const visible = (page: Page, role: Parameters<Page["getByRole"]>[0], name: string) =>
  page.getByRole(role, { name }).and(page.locator(":visible"));

export const THEMES = ["dark", "light"] as const;

export async function useTheme(page: Page, theme: (typeof THEMES)[number]): Promise<void> {
  await page.context().addCookies([{ name: "tenshi_theme", value: theme, url: E2E.webOrigin }]);
}

/** The alerts of the page itself (not the route announcer that Next.js keeps for screen readers). */
export const alerts = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

/** The links of the emails that the mock "sent" (the last registration and the last recovery). */
export async function emailTokens(request: APIRequestContext): Promise<EmailTokens> {
  return (await request.get(`${E2E.mockUrl}/__tokens`)).json() as Promise<EmailTokens>;
}
interface EmailTokens {
  register: string | null;
  /** The language the last sign-up asked its emails in. */
  registerLanguage: string | null;
  forgot: string | null;
  emailChange: string | null;
  unsubscribe: string;
  resends: string[];
}

/** What the fake provider of the mock does next: an error code, the account it signs in, or a foreign code. */
export async function configureOAuth(
  request: APIRequestContext,
  scenario: { error?: string | null; user?: string; foreign?: boolean },
): Promise<void> {
  await request.post(`${E2E.mockUrl}/__oauth`, { data: scenario });
}

/** Signs in through the mock directly, so the account has one more session on "another device". */
export async function openOtherSession(request: APIRequestContext, email: string): Promise<void> {
  await request.post(`${E2E.mockUrl}/auth/login`, {
    headers: { "x-api-key": E2E.apiKey },
    data: { email, password: TEST_PASSWORD },
  });
}

/**
 * Makes the public price list match the mock now. The web keeps it for a second (`TENSHI_FRONTEND_PLANS_REVALIDATE_SECONDS`
 * in `playwright.config.ts`) and serves an expired copy once while it reads a new one: let the copy expire, ask once to
 * start the new read, and give it a moment, so the next visit of the test sees the current prices.
 */
export async function refreshPrices(page: Page): Promise<void> {
  await page.waitForTimeout(1100);
  await page.request.get("/pricing");
  await page.waitForTimeout(400);
}

/** Pixels the page is wider than the screen (0: nothing scrolls sideways). */
export const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/** Changes the language of the page from the picker of the shell, with the page in English. */
export async function inLanguage(page: Page, name: string, code: string): Promise<void> {
  await visible(page, "button", "Language").click();
  await page.getByRole("menuitemradio", { name }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", code);
  await page.waitForLoadState("networkidle");
}

/** Opens a page and waits until the browser finished loading it, so the first click already finds React awake. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}
