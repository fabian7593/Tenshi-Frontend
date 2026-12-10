import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  open,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
  visible,
} from "./helpers";

/**
 * The browser console stays clean: no CSP violation (the policy has no `'unsafe-inline'` for scripts or style elements)
 * and no `console.error` of any kind, in both themes, on the main screens of every area. This is the test that keeps the
 * web free of inline styles: a style that the policy refuses is an error in the console, and it fails here.
 */

/** Everything the page reports as wrong: console errors, uncaught errors and CSP violation events. */
function watchConsole(page: Page): () => string[] {
  const found: string[] = [];
  const where = () => page.url().replace(/\?.*$/, "");
  page.on("console", (message) => {
    if (message.type() === "error") found.push(`console.error at ${where()}: ${message.text()}`);
  });
  page.on("pageerror", (error) => {
    found.push(`uncaught error at ${page.url()}: ${error.message}`);
  });
  return () => found;
}

/** Collects `securitypolicyviolation` events (the blocked directive and what was blocked, never page content). */
async function recordViolations(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const store: string[] = ((window as unknown as { __csp?: string[] }).__csp = []);
    document.addEventListener("securitypolicyviolation", (event) => {
      store.push(
        `${event.violatedDirective} blocked ${event.blockedURI || "inline"} at ${event.sourceFile}:${event.lineNumber}`,
      );
    });
  });
}

const violations = (page: Page) =>
  page.evaluate(() => (window as unknown as { __csp?: string[] }).__csp ?? []);

async function visitAll(page: Page, paths: readonly string[]): Promise<string[]> {
  const seen: string[] = [];
  for (const path of paths) {
    await open(page, path);
    seen.push(...(await violations(page)).map((item) => `${path}: ${item}`));
  }
  return seen;
}

const CLIENT_PATHS = [
  "/app",
  "/billing",
  "/billing/plans",
  "/billing/checkout?kind=buy&plan=agency&price=3",
  "/billing/payments",
  "/billing/usage",
  "/credits",
  "/account",
  "/account/sessions",
  "/pricing",
] as const;
const OWNER_PATHS = ["/org", "/org/members", "/org/brand", "/org/roles"] as const;
const PLATFORM_PATHS = [
  "/platform",
  "/platform/plans",
  "/platform/subscriptions",
  "/platform/payments",
  "/platform/metrics",
] as const;

for (const theme of THEMES) {
  test.describe(`the console is clean, ${theme} theme`, () => {
    test.beforeEach(async ({ request, page }) => {
      await resetMock(request);
      // The screens that are off by default: the roles of the company and its brand
      await request.post(`${E2E.mockUrl}/__custom_roles`, { data: { on: true } });
      await request.post(`${E2E.mockUrl}/__tenancy`, { data: { branding: "white_label" } });
      await useTheme(page, theme);
      await refreshPrices(page);
      await recordViolations(page);
    });

    test("sign-in, the start page, billing, checkout, payments and credits", async ({ page }) => {
      const problems = watchConsole(page);
      await open(page, "/sign-in");
      expect(await violations(page)).toEqual([]);
      await signIn(page, USERS.client);
      expect(await visitAll(page, CLIENT_PATHS)).toEqual([]);
      expect(problems()).toEqual([]);
    });

    test("menus, the command palette, a select, a dialog and the phone sheet", async ({ page }) => {
      const problems = watchConsole(page);
      await signIn(page, USERS.owner);
      await visible(page, "button", "Menu of Olga Owner").click();
      await expect(page.getByRole("menuitem", { name: "Account" })).toBeVisible();
      await page.keyboard.press("Escape");
      await page.keyboard.press("Control+k");
      await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
      await page.keyboard.press("Escape");
      // A select with a list
      await open(page, "/account/preferences");
      await page.getByRole("combobox").first().click();
      await expect(page.getByRole("option").first()).toBeVisible();
      await page.keyboard.press("Escape");
      await open(page, "/org/members");
      await open(page, "/org/roles");
      // The phone structure and its sheet
      await page.setViewportSize({ width: 375, height: 812 });
      await open(page, "/org");
      await page.getByRole("button", { name: "More" }).click();
      await expect(page.getByRole("dialog", { name: "More" })).toBeVisible();
      expect(await violations(page)).toEqual([]);
      expect(problems()).toEqual([]);
    });

    test("the company of the owner", async ({ page }) => {
      const problems = watchConsole(page);
      await signIn(page, USERS.owner);
      expect(await visitAll(page, OWNER_PATHS)).toEqual([]);
      expect(problems()).toEqual([]);
    });

    test("the platform", async ({ page }) => {
      const problems = watchConsole(page);
      await signIn(page, USERS.superAdmin);
      expect(await visitAll(page, PLATFORM_PATHS)).toEqual([]);
      expect(problems()).toEqual([]);
    });
  });
}
