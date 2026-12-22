import { expect, type Browser, type Page } from "@playwright/test";

/** Opens a page and waits until the browser finished loading it, so the first click already finds React awake. */
export async function open(page: Page, path: string): Promise<void> {
  await page.goto(path);
  await page.waitForLoadState("networkidle");
}

/**
 * Makes the public price list match the backend now. The web keeps it for a second and serves an expired copy once while
 * it reads a new one: let the copy expire, ask once to start the new read, and give it a moment, so the next visit of
 * the test sees the current prices (a plan made a moment ago, a price archived).
 */
export async function refreshPrices(page: Page): Promise<void> {
  await page.waitForTimeout(1100);
  await page.request.get("/pricing");
  await page.waitForTimeout(600);
}

/** Fills the sign-in form (English interface) and submits it. */
export async function submitSignIn(page: Page, email: string, password: string): Promise<void> {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Signs in on the page and waits to leave the sign-in screen. */
export async function signIn(
  page: Page,
  email: string,
  password: string,
  path = "/sign-in",
): Promise<void> {
  await open(page, path);
  await submitSignIn(page, email, password);
  await expect(page).not.toHaveURL(/\/sign-in/);
  await expect(page).toHaveTitle(/\S/);
}

/** A fresh browser context with no cookie of the web: "another device". */
export async function otherDevice(browser: Browser, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ baseURL });
  return context.newPage();
}

export const alerts = (page: Page) => page.locator('[role="alert"]:not(#__next-route-announcer__)');

/** The visible one of the controls that the shell draws once per layout (phone, tablet and computer). */
export const visible = (page: Page, role: Parameters<Page["getByRole"]>[0], name: string) =>
  page.getByRole(role, { name }).and(page.locator(":visible"));
