import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, mockCalls, open, resetMock, signIn, useTheme } from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";
import { phrase } from "./project";

/** The news by email: the box of the sign-up, the question of who was never asked, and the count of who gets them. */
const control = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__intents`, { data })).json() as Promise<{
    news: Record<string, boolean>;
  }>;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

const box = (page: Page) => page.getByLabel(phrase("legal", "legal.news.label"));
const question = (page: Page) => page.getByTestId("news-question");

async function register(page: Page, email: string): Promise<void> {
  await page.getByLabel("First name", { exact: true }).fill("Ana");
  await page.getByLabel("Last name", { exact: true }).fill("Client");
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
}

test("an application without news asks nobody", async ({ page }) => {
  await open(page, "/register");
  await expect(page.getByRole("button", { name: "Create account" })).toBeVisible();
  await expect(box(page)).toHaveCount(0);
  await signIn(page, USERS.client);
  await open(page, "/app");
  await expect(question(page)).toHaveCount(0);
});

test.describe("with the news on", () => {
  test.beforeEach(async ({ request }) => {
    await control(request, { newsletter: true });
  });

  test("the box starts empty, is not needed, and its answer goes with the sign-up", async ({
    page,
    request,
  }) => {
    await open(page, "/register");
    await expect(box(page)).not.toBeChecked();
    await register(page, "news-no@example.com");
    await open(page, "/register");
    await box(page).check();
    await register(page, "news-yes@example.com");
    expect((await control(request)).news).toEqual({
      "news-no@example.com": false,
      "news-yes@example.com": true,
    });
  });

  test("who was never asked is asked once, and the answer is for good", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/app");
    await question(page)
      .getByRole("button", { name: phrase("account", "account.news.question.no") })
      .click();
    await expect(question(page)).toHaveCount(0);
    expect((await control(request)).news[USERS.client]).toBe(false);
    await open(page, "/app");
    await expect(page.getByRole("main")).toBeVisible();
    await expect(question(page)).toHaveCount(0);
    // It can be changed in Preferences, and that is the same answer
    await open(page, "/account/preferences");
    await page.getByRole("switch", { name: phrase("account", "account.news.label") }).click();
    await expect.poll(async () => (await control(request)).news[USERS.client]).toBe(true);
  });

  test("the screen of the terms asks it too, apart and optional", async ({ page, request }) => {
    await control(request, { consents: "on" });
    await signIn(page, USERS.client);
    await open(page, "/app");
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toBeVisible();
    // One question at a time: the one of the frame waits
    await expect(question(page)).toHaveCount(0);
    await page.getByLabel(/I accept the terms of service/).check();
    await page.getByLabel(/I accept the privacy policy/).check();
    await box(page).check();
    await page.getByRole("button", { name: "Accept and continue" }).click();
    await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(
      0,
    );
    await expect(question(page)).toHaveCount(0);
    expect((await control(request)).news[USERS.client]).toBe(true);
    const sent = (await mockCalls(request)).filter((call) => call.path === "/me/profile");
    expect(sent.some((call) => call.method === "PUT")).toBe(true);
  });

  test("the super admin is not asked, and sees how many people get the news before writing", async ({
    page,
    request,
  }) => {
    await request.post(`${E2E.mockUrl}/__email`, { data: { on: true, newsletter: true } });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/email");
    await expect(question(page)).toHaveCount(0);
    await expect(
      page.getByTestId("email-status").getByText("Subscribed", { exact: true }),
    ).toBeVisible();
    await expect(page.getByText("Only people who said they want your news")).toBeVisible();
    await open(page, "/platform/email/new");
    await expect(page.getByTestId("announcement-subscribed")).toHaveText(
      "36 people get your announcements today.",
    );
  });

  for (const theme of THEMES) {
    test(`the box and the question are accessible (${theme})`, async ({ page }) => {
      await useTheme(page, theme);
      await open(page, "/register");
      await expect(box(page)).toBeVisible();
      await expectNoViolations(page, `register with the news ${theme}`);
      await signIn(page, USERS.client);
      await open(page, "/app");
      await expect(question(page)).toBeVisible();
      await expectNoViolations(page, `question of the news ${theme}`);
    });
  }
});
