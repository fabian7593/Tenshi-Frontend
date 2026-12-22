import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  LANGUAGES,
  THEMES,
  USERS,
  mockCalls,
  open,
  overflow,
  refreshPrices,
  resetMock,
  signIn,
  speak,
  useTheme,
  visible,
} from "./helpers";

/**
 * Two tabs of one browser (specs/110-saas-shapes-and-roles.md section 20). The session is one cookie for all of them:
 * when a tab goes to another company, the others keep showing the one before. Olga owns Acme and Globex.
 */

const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);
const changed = (page: Page) => page.getByRole("alertdialog");

/** Changes the company in a tab, as a person does. */
async function switchTo(page: Page, from: string, to: string): Promise<void> {
  await switcher(page, from).click();
  await page.getByRole("menuitemradio", { name: new RegExp(to) }).click();
  await expect(switcher(page, to)).toBeVisible();
}

/** The same browser, one more tab. */
async function secondTab(page: Page, path = "/app"): Promise<Page> {
  const tab = await page.context().newPage();
  await open(tab, path);
  return tab;
}

/** What was written in the backend, without the traffic of signing in and changing the company. */
const writes = async (request: APIRequestContext): Promise<string[]> =>
  (await mockCalls(request))
    .filter((call) => call.method !== "GET" && !/^\/(auth|me\/organization)/.test(call.path))
    .map((call) => `${call.method} ${call.path}`);

/**
 * A tab that hears nothing: the other tabs do not reach it and it never asks. The server has to hold the door alone, as
 * it does for the second in which a person is quicker than the notice.
 */
async function deaf(page: Page): Promise<void> {
  await page.addInitScript(() => {
    Object.defineProperty(window, "BroadcastChannel", {
      value: class {
        onmessage = null;
        postMessage(): void {
          /* Nobody hears it */
        }
      },
    });
  });
  await page.route("**/api/drawn-for", (route) => route.abort());
}

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

test.describe("the window", () => {
  test("says at once that another tab changed the company, and going on shows the new one", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    const other = await secondTab(page);
    await switchTo(other, "Acme Inc.", "Globex");
    const dialog = changed(page);
    await expect(dialog).toContainText("You switched to Globex in another tab");
    await expect(dialog).toContainText("This tab still shows Acme Inc.");
    await expect(dialog).not.toContainText("Nothing was done or charged.");
    // There is something else under it, so it does not go away by itself
    await page.keyboard.press("Escape");
    await expect(dialog).toBeVisible();
    await expectNoViolations(page, "another company in another tab", true);
    await dialog.getByRole("button", { name: "Continue in Globex" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(switcher(page, "Globex")).toBeVisible();
    await expect(changed(other)).toHaveCount(0);
  });

  test("the way back leaves the page as it was, with what the person was typing", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/invitations");
    await page.getByLabel("Email", { exact: true }).fill("new.person@example.com");
    const other = await secondTab(page);
    await switchTo(other, "Acme Inc.", "Globex");
    await changed(page).getByRole("button", { name: "Back to Acme Inc." }).click();
    await expect(changed(page)).toHaveCount(0);
    await expect(page.getByLabel("Email", { exact: true })).toHaveValue("new.person@example.com");
    // Now the other tab is the one that fell behind
    await expect(changed(other)).toContainText("You switched to Acme Inc. in another tab");
    await page.getByRole("button", { name: "Send invitation" }).click();
    await expect(page.getByText("new.person@example.com").first()).toBeVisible();
    expect(await writes(request)).toContain("POST /organization_invitation/add");
  });

  test("two tabs of the same company, and an account without companies, are never disturbed", async ({
    page,
  }) => {
    for (const email of [USERS.owner, USERS.client]) {
      await page.context().clearCookies();
      await signIn(page, email);
      await open(page, "/account");
      const other = await secondTab(page);
      await other.reload();
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      await page.waitForLoadState("networkidle");
      await expect(changed(page)).toHaveCount(0);
      await other.close();
    }
  });

  test("closing the session in another tab, or signing in as somebody else, is told too", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    const other = await secondTab(page, "/account");
    await visible(other, "button", "Menu of Olga Owner").click();
    await other.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(other).toHaveURL(/\/sign-in/);
    await expect(changed(page)).toContainText("Your session was closed");
    await signIn(other, USERS.client);
    await expect(changed(page)).toContainText(`You signed in as ${USERS.client} in another tab`);
    await changed(page).getByRole("button", { name: "Continue" }).click();
    await expect(page).toHaveURL(/\/app$/);
    await expect(changed(page)).toHaveCount(0);
  });

  test("a support visit that starts or ends in another tab is told", async ({ page, request }) => {
    await request.post(`${E2E.mockUrl}/__support`, { data: { access: "read" } });
    await signIn(page, "sue.super@example.com");
    await open(page, "/platform/users");
    const other = await secondTab(page, "/platform/organizations/org-1");
    await other.getByRole("button", { name: "Enter as support" }).click();
    await other.getByRole("dialog").getByRole("textbox").fill("Ticket 4821");
    await other.getByRole("dialog").getByRole("button", { name: "Enter company" }).click();
    await expect(other.getByTestId("support-banner")).toBeVisible();
    await expect(changed(page)).toContainText("You entered Acme Inc. as support in another tab");
    await changed(page).getByRole("button", { name: "Leave support" }).click();
    await expect(changed(page)).toHaveCount(0);
    await expect(changed(other)).toContainText("The support visit ended");
    await changed(other).getByRole("button", { name: "Continue" }).click();
    await expect(other.getByTestId("support-banner")).toHaveCount(0);
  });

  for (const theme of THEMES)
    test(`fits a phone in every language (${theme})`, async ({ page }) => {
      test.setTimeout(180_000);
      await page.setViewportSize({ width: 390, height: 844 });
      await useTheme(page, theme);
      await signIn(page, USERS.owner);
      for (const locale of LANGUAGES) {
        await speak(page, locale);
        await open(page, "/org/members");
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await page.route("**/api/drawn-for", (route) =>
          route.fulfill({ json: { kind: "company", company: "Globex", canGoBack: true } }),
        );
        await page.evaluate(() => window.dispatchEvent(new Event("focus")));
        await expect(changed(page)).toContainText("Globex");
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        await expectNoViolations(page, `another company (${theme}, ${locale})`, true);
        await page.unroute("**/api/drawn-for");
        // The window covers the menu of the languages: the page starts again without it
        await open(page, "/org/members");
      }
    });
});

test.describe("the closed door", () => {
  /** A deaf tab of Acme at `path`, with the session already in Globex. */
  async function behind(page: Page, path: string): Promise<void> {
    await signIn(page, USERS.owner);
    await deaf(page);
    await open(page, path);
    const other = await secondTab(page);
    await switchTo(other, "Acme Inc.", "Globex");
    await other.close();
    await expect(changed(page)).toHaveCount(0);
  }
  const refused = async (page: Page) => {
    await expect(changed(page)).toContainText("Nothing was done or charged.");
    await expect(switcher(page, "Globex")).toHaveCount(0);
  };

  test("a payment is not made in the other company", async ({ page, request }) => {
    await request.post(`${E2E.mockUrl}/__billing`, { data: { sub: "none" } });
    await behind(page, "/billing/checkout?kind=buy&plan=agency&price=3");
    await page.getByTestId("test-cards").getByRole("combobox").click();
    await page.getByRole("option", { name: "Card that works" }).click();
    await page.getByTestId("checkout-pay").click();
    await refused(page);
    expect(await writes(request)).toEqual([]);
    const { charged } = (await (
      await request.post(`${E2E.mockUrl}/__billing`, { data: {} })
    ).json()) as { charged: number };
    expect(charged).toBe(0);
  });

  test("an invitation stays out of the other company", async ({ page, request }) => {
    await behind(page, "/org/invitations");
    await page.getByLabel("Email", { exact: true }).fill("new.person@example.com");
    await page.getByRole("button", { name: "Send invitation" }).click();
    await refused(page);
    expect(await writes(request)).toEqual([]);
  });

  test("closing the company on the screen does not close the other one", async ({
    page,
    request,
  }) => {
    await behind(page, "/org/settings");
    await page.getByLabel("Type Acme Inc. to confirm", { exact: true }).fill("Acme Inc.");
    await page.getByRole("button", { name: /^Schedule closing for/ }).click();
    await refused(page);
    expect(await writes(request)).toEqual([]);
  });

  test("canceling the subscription on the screen does not cancel the other one", async ({
    page,
    request,
  }) => {
    await request.post(`${E2E.mockUrl}/__billing`, { data: { sub: "activeAuto" } });
    await behind(page, "/billing");
    // The question is of the page, which is still of Acme; the answer is the one that does not pass
    await page.getByRole("button", { name: "Cancel subscription" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Cancel subscription" }).click();
    await refused(page);
    expect(await writes(request)).toEqual([]);
  });

  test("another page of the old tab does not open with the data of the other company", async ({
    page,
  }) => {
    await behind(page, "/org/members");
    await page.getByRole("link", { name: "Subscription" }).and(page.locator(":visible")).click();
    await refused(page);
  });

  test("a file of the old tab is not given, and the page says why", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/privacy");
    const href = await page.getByRole("link", { name: /Download/ }).getAttribute("href");
    expect(href).toContain("drawn_for=");
    expect((await page.request.get(href ?? "")).headers()["content-disposition"]).toContain(
      "attachment",
    );
    await page.context().clearCookies();
    await signIn(page, USERS.owner);
    await open(page, href ?? "");
    await expect(
      page.getByRole("heading", { name: "You changed company or account in another tab" }),
    ).toBeVisible();
    await expectNoViolations(page, "a file of another company");
  });
});
