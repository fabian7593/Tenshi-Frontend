import { expect, type APIRequestContext, type Page, type Locator } from "@playwright/test";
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
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/**
 * Opens the command palette with Ctrl+K. The shell listens for the keys once it is ready: on a slow runner the first press
 * can come before, so it is pressed again until the palette is open.
 */
export async function openCommandPalette(page: Page): Promise<Locator> {
  const dialog = page.getByRole("dialog", { name: "Command palette" });
  await expect(async () => {
    if (!(await dialog.isVisible())) await page.keyboard.press("Control+k");
    await expect(dialog).toBeVisible({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
  return dialog;
}

export async function signIn(page: Page, email: string, path = "/sign-in"): Promise<void> {
  // Signing in writes the theme of the account ("system"): a theme a test chose before (useTheme) is put back after it
  const chosen = (await page.context().cookies(E2E.webOrigin)).find(
    (cookie) => cookie.name === "tenshi_theme",
  )?.value;
  // A page left open notices by itself that its session is gone and leaves, which would cut the step of the test
  await expect(async () => {
    await page.goto("about:blank");
  }).toPass();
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

/**
 * The visible one of the controls that the shell draws once per layout (phone, tablet and computer). `exact`: only that name,
 * not a card of the start page that begins with it.
 */
export const visible = (
  page: Page,
  role: Parameters<Page["getByRole"]>[0],
  name: string,
  exact = false,
) => page.getByRole(role, { name, exact }).and(page.locator(":visible"));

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
  // A connection that was kept open may be closed by the server just when it is used again: only that is repeated
  await page.request.get("/pricing", { maxRetries: 2 });
  await page.waitForTimeout(400);
}

/** The address of a file as the links of this page write it: with the mark of whom the page was drawn for. */
export async function fileOf(page: Page, path: string): Promise<string> {
  const mark = (await page.locator("html").getAttribute("data-drawn-for")) ?? "";
  return `${path}${path.includes("?") ? "&" : "?"}drawn_for=${encodeURIComponent(mark)}`;
}

/** Pixels the page is wider than the screen (0: nothing scrolls sideways). */
export const overflow = (page: Page): Promise<number> =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

/**
 * Clicks [item] of an open menu the way a person does: the pointer travels to it. A submenu closes when a mouse jumps out of
 * its trigger in one step (Playwright's click), while a person's mouse, a finger and the keyboard keep it open.
 */
export async function clickInMenu(page: Page, item: Locator): Promise<void> {
  await item.waitFor({ state: "visible" });
  const box = await item.boundingBox();
  if (box !== null)
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 12 });
  await item.click();
}

/** Opens the account menu that is on screen (in the "More" sheet on a phone). */
export async function openAccountMenu(page: Page): Promise<void> {
  const menu = page.getByTestId("user-menu").and(page.locator(":visible"));
  if ((await menu.count()) === 0) await visible(page, "button", "More").click();
  await menu.click();
}

/**
 * Opens the language menu: the button of the public pages (or of the top bar, with LAYOUT.TOPBAR.LANGUAGE), or, signed in,
 * the "Language" submenu of the account menu (by default). [buttonName] is part of the name of the button.
 */
export async function openLanguages(page: Page, buttonName: string): Promise<void> {
  const button = visible(page, "button", buttonName);
  if ((await button.count()) > 0) {
    await button.click();
    return;
  }
  await openAccountMenu(page);
  await page.getByTestId("menu-language").click();
}

/** Changes the language of the page from the picker of the shell, with the page in English. */
export async function inLanguage(page: Page, name: string, code: string): Promise<void> {
  await openLanguages(page, "Language");
  await clickInMenu(page, page.getByRole("menuitemradio", { name }));
  await expect(page.locator("html")).toHaveAttribute("lang", code);
  await page.waitForLoadState("networkidle");
}

export const LANGUAGES = ["en", "es", "pt-BR", "zh-CN", "ja"] as const;
const OWN_NAME: Record<string, string> = {
  en: "English",
  es: "Español",
  "pt-BR": "Português (Brasil)",
  "zh-CN": "简体中文",
  ja: "日本語",
};

/** Changes the language of the person who is signed in, from any language (`inLanguage` starts from the English page). */
export async function speak(page: Page, code: (typeof LANGUAGES)[number]): Promise<void> {
  const html = page.locator("html");
  const now = (await html.getAttribute("lang")) ?? "";
  if (now === code) return;
  // On a phone the menu is inside another one: it is used at the size of a computer, and the size comes back after it
  const size = page.viewportSize();
  await page.setViewportSize({ width: 1366, height: 900 });
  // The button says the language of now with its own name («Idioma: Español»), so it is found in any of them
  await openLanguages(page, `: ${OWN_NAME[now] ?? now}`);
  await clickInMenu(page, page.locator(`[role="menuitemradio"][lang="${code}"]`));
  await expect(html).toHaveAttribute("lang", code);
  await page.waitForLoadState("networkidle");
  if (size !== null) await page.setViewportSize(size);
}

/** Opens a page and waits until the browser finished loading it, so the first click already finds React awake. */
export async function open(page: Page, path: string): Promise<void> {
  await again(() => page.goto(path));
  await page.waitForLoadState("networkidle");
}

/** Loads the page again (see `again`). */
export async function reload(page: Page): Promise<void> {
  await again(() => page.reload());
}

/**
 * Firefox and WebKit stop a visit when the page of the last step moves on by itself at that moment (a refresh after a
 * save, for example; Chromium lets the visit win): the visit is asked again, up to three times, half a second apart.
 */
async function again(visit: () => Promise<unknown>): Promise<void> {
  for (let attempt = 1; ; attempt += 1) {
    try {
      await visit();
      return;
    } catch (error) {
      const text = String(error);
      const stopped =
        text.includes("NS_BINDING_ABORTED") || text.includes("interrupted by another navigation");
      if (!stopped || attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}
