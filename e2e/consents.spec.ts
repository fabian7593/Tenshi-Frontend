import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  configureOAuth,
  mockCalls,
  open,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
} from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";

interface Intents {
  required: { type: string; version: string }[];
  registered: { email: string; consents: { type: string; version: string }[] }[];
  intents: Record<string, { plan_code: string; price_id: number | null }>;
}
/** `consents`: off, on or newTerms; `acceptFor`: an email that accepted the texts in force now. */
const intents = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__intents`, { data })).json() as Promise<Intents>;

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const boxes = (page: Page) => page.locator('input[name^="consent_"]');

async function fillRegister(page: Page, email: string): Promise<void> {
  await page.getByLabel("First name", { exact: true }).fill("Ana");
  await page.getByLabel("Last name", { exact: true }).fill("Client");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
}

test.describe("the terms at sign-up", () => {
  test("a project that asks for none has the plain form and no gate", async ({ page }) => {
    await open(page, "/register");
    await expect(boxes(page)).toHaveCount(0);
    await signIn(page, USERS.client);
    await open(page, "/app");
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(
      0,
    );
  });

  test("one box per required text, each linked to its page, and nothing is sent without them", async ({
    page,
    request,
  }) => {
    await intents(request, { consents: "on" });
    await open(page, "/register");
    await expect(boxes(page)).toHaveCount(2);
    await expect(page.getByRole("link", { name: "terms of service" })).toHaveAttribute(
      "href",
      "/terms",
    );
    await expect(page.getByRole("link", { name: "privacy policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
    // Another tab, so what the person typed is not lost
    for (const name of ["terms of service", "privacy policy"]) {
      const link = page.getByRole("link", { name });
      await expect(link).toHaveAttribute("target", "_blank");
      await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }

    await fillRegister(page, USERS.client);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("You need to accept this to continue.").first()).toBeVisible();
    expect((await mockCalls(request)).some((call) => call.path === "/auth/register")).toBe(false);

    await page.getByLabel(/I accept the terms of service/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("You need to accept this to continue.").first()).toBeVisible();
    expect((await mockCalls(request)).some((call) => call.path === "/auth/register")).toBe(false);

    await page.getByLabel(/I accept the privacy policy/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    // The versions sent are the ones the backend published, not ones of the web
    const after = await intents(request);
    expect(after.registered[0]?.consents).toEqual([
      { type: "terms", version: "2026-01" },
      { type: "privacy", version: "2026-01" },
    ]);
  });

  test("a sign-up with the plan chosen sends it to the server", async ({ page, request }) => {
    await intents(request, { consents: "on" });
    await open(page, "/register?plan=agency&price=3");
    await fillRegister(page, USERS.client);
    await page.getByLabel(/I accept the terms of service/).check();
    await page.getByLabel(/I accept the privacy policy/).check();
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    expect((await intents(request)).intents[USERS.client]).toEqual({
      plan_code: "agency",
      price_id: 3,
      quantity: null,
    });
  });
});

test.describe("a new version of the terms", () => {
  test("holds the app pages behind one screen until it is accepted, and leaves the account open", async ({
    page,
    request,
  }) => {
    await intents(request, { consents: "on", acceptFor: USERS.client });
    await intents(request, { consents: "newTerms" });
    await signIn(page, USERS.client);
    await open(page, "/app");
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toBeVisible();
    // Only the text that changed is asked
    await expect(boxes(page)).toHaveCount(1);
    await expect(page.getByRole("heading", { name: "Your workspace" })).toHaveCount(0);

    // The account area (privacy, sign-out) stays open
    await open(page, "/account");
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(
      0,
    );

    await open(page, "/app");
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await expect(page.getByText("You need to accept this to continue.")).toBeVisible();
    await page.getByLabel(/I accept the terms of service/).check();
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await expect(page.getByRole("heading", { name: "Your workspace" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(
      0,
    );
  });

  test("is decided on the server: the page does not run, so none of its data is sent", async ({
    page,
    request,
  }) => {
    await intents(request, { consents: "on", acceptFor: USERS.client });
    await intents(request, { consents: "newTerms" });
    await signIn(page, USERS.client);
    // The whole answer is a redirect to the gate: no page of the app, no HTML with its data
    const response = await page.request.get("/billing/plans", { maxRedirects: 0 });
    expect(response.status()).toBe(307);
    expect(response.headers()["location"]).toContain("/accept-terms?returnTo=%2Fbilling%2Fplans");
    expect(await response.text()).not.toContain("data-plan=");
    // The gate is its own address, and a payment left half way can still be followed
    await open(page, "/billing/return?payment=PAY-NOTMINE1");
    await expect(page.getByText("We did not find that payment")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(
      0,
    );
    // After accepting, the person lands on the page they asked for
    await open(page, "/billing/plans");
    await expect(page).toHaveURL(/\/accept-terms\?returnTo=/);
    await page.getByLabel(/I accept the terms of service/).check();
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await expect(page).toHaveURL(/\/billing\/plans/);
  });

  test("signing in lands on the gate and stays there (the frame of the app never redirects)", async ({
    page,
    request,
  }) => {
    await intents(request, { consents: "on", acceptFor: USERS.client });
    await intents(request, { consents: "newTerms" });
    // The sign-in answers with the first page of the app already drawn. A redirect thrown by the layout stayed in the
    // browser's copy of the frame (a layout is not drawn again on the next step), so the page went to the gate again
    // and again
    let steps = 0;
    page.on("framenavigated", (frame) => {
      if (frame === page.mainFrame()) steps += 1;
    });
    await signIn(page, USERS.client);
    await expect(page).toHaveURL(/\/accept-terms\?returnTo=/);
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toBeVisible();
    // When the page wakes up, the app writes its state in the history once, at the same address, and that counts as one
    // more step (in Firefox it may come a moment after the heading shows). Counting starts once no step came for half a
    // second; a loop never stops long enough for that
    await expect
      .poll(async () => {
        const before = steps;
        await page.waitForTimeout(500);
        return steps === before;
      })
      .toBe(true);
    const landed = steps;
    await page.waitForTimeout(1500);
    expect(steps - landed).toBe(0);
    // Accepting goes on to the page the sign-in was taking the person to, inside the frame of the app
    await page.getByLabel(/I accept the terms of service/).check();
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(
      0,
    );
    await expect(page).not.toHaveURL(/accept-terms/);
  });

  for (const theme of THEMES) {
    test(`the gate, the sign-up and the legal page have no accessibility violations (${theme})`, async ({
      page,
      request,
    }) => {
      await useTheme(page, theme);
      await intents(request, { consents: "on", acceptFor: USERS.client });
      await open(page, "/register");
      await expectNoViolations(page, `register ${theme}`);
      await open(page, "/terms");
      await expectNoViolations(page, `terms ${theme}`);
      await intents(request, { consents: "newTerms" });
      await signIn(page, USERS.client);
      // The sign-in applies the theme of the account: the one under test is set after it
      await useTheme(page, theme);
      await open(page, "/app");
      await expect(
        page.getByRole("heading", { name: "Accept the terms to continue" }),
      ).toBeVisible();
      await expectNoViolations(page, `gate ${theme}`);
    });
  }

  test("the gate and the sign-up fit 390 px wide", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 800 });
    await intents(request, { consents: "on", acceptFor: USERS.client });
    await open(page, "/register");
    expect(await overflow(page)).toBe(0);
    await intents(request, { consents: "newTerms" });
    await signIn(page, USERS.client);
    await open(page, "/app");
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toBeVisible();
    expect(await overflow(page)).toBe(0);
  });
});

test.describe("the legal pages", () => {
  test("are public and say they are an example until the project writes its own", async ({
    page,
  }) => {
    for (const [path, title] of [
      ["/terms", "Terms of service"],
      ["/privacy", "Privacy policy"],
    ] as const) {
      await open(page, path);
      await expect(page.getByRole("heading", { level: 1, name: title })).toBeVisible();
      await expect(page.getByText(/This is an example text/)).toBeVisible();
    }
  });

  test("the checkout links to them", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/billing/checkout?kind=buy&plan=agency&price=3");
    await expect(page.getByRole("link", { name: "terms of service" })).toHaveAttribute(
      "href",
      "/terms",
    );
    await expect(page.getByRole("link", { name: "privacy policy" })).toHaveAttribute(
      "href",
      "/privacy",
    );
  });
});

test.describe("the plan chosen lives on the server", () => {
  test("a social sign-up with the cookie saves it, and another device lands on it", async ({
    page,
    request,
    context,
    browser,
  }) => {
    await configureOAuth(request, { user: USERS.client });
    await context.addCookies([{ name: "tenshi_plan", value: "agency:3", url: E2E.webOrigin }]);
    await open(page, "/sign-in");
    await page.getByRole("link", { name: "Continue with Google" }).click();
    await expect(page).toHaveURL(/\/billing\/plans/);
    await expect(page.getByTestId("chosen-plan")).toContainText("You chose Agency");
    // The server has it now and the cookie is gone
    expect((await intents(request)).intents[USERS.client]?.plan_code).toBe("agency");
    await expect
      .poll(async () => (await context.cookies()).some((item) => item.name === "tenshi_plan"))
      .toBe(false);

    // Another device has no cookie: the server's plan leads it to the same page
    const other = await browser.newContext({ baseURL: E2E.webOrigin });
    const second = await other.newPage();
    await signIn(second, USERS.client);
    await expect(second).toHaveURL(/\/billing\/plans/);
    await expect(second.getByTestId("chosen-plan")).toContainText("You chose Agency");
    await other.close();
  });
});
