import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  LANGUAGES,
  THEMES,
  USERS,
  open,
  overflow,
  resetMock,
  signIn,
  speak,
  useTheme,
} from "./helpers";

/** Step 8: the prompts of the AI (P18, P19) and the state of the search (P20). `/__prompts` turns both modules on. */
const promptsMock = (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}/__prompts`, { data });

const LIST = "/platform/ai/prompts";
const SEARCH = "/platform/ai/search";
const dialogOf = (page: Page) => page.getByRole("dialog");

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await request.post(`${E2E.mockUrl}/__ai`, { data: { on: true } });
  await promptsMock(request, { on: true });
});

test.describe("the prompts of the AI (step 8)", () => {
  test("the list says what each one is, which version answers and what is on trial", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/ai");
    await page.getByRole("link", { name: "Prompts", exact: true }).click();
    await expect(page).toHaveURL(/\/platform\/ai\/prompts$/);
    const row = page.getByRole("row").filter({ hasText: "Chat, basic" });
    await expect(row).toContainText("v4");
    await expect(row).toContainText("v5 at 20%");
    await expect(row).toContainText("Today");
    await expectNoViolations(page, "the prompts");
    await page.getByRole("searchbox", { name: "Search a prompt" }).fill("support");
    await expect(page.getByRole("row").filter({ hasText: "Support reply" })).toBeVisible();
    await expect(row).toHaveCount(0);
  });

  test("a new prompt: created, written, published", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, LIST);
    await page.getByTestId("prompt-new").click();
    const dialog = dialogOf(page);
    // The identifier comes from the name; the developer may write another one, folded
    await dialog.getByRole("textbox", { name: "Name", exact: true }).fill("Sales welcome");
    await dialog.getByRole("button", { name: "For the developer" }).click();
    const identifier = dialog.getByRole("textbox", { name: "Identifier" });
    await expect(identifier).toHaveValue("sales_welcome");
    await identifier.fill("support.reply");
    await dialog.getByTestId("prompt-save").click();
    await expect(dialog).toContainText("There is already a prompt with this name");
    await dialog.getByRole("textbox", { name: "Identifier" }).fill("sales.welcome");
    await expect(dialog).toContainText("In the list: Sales welcome");
    await dialog.getByRole("textbox", { name: "What it is for" }).fill("Says hello to a customer");
    await expectNoViolations(page, "the window of a new prompt");
    await dialog.getByTestId("prompt-save").click();
    await expect(page).toHaveURL(/\/platform\/ai\/prompts\/sales\.welcome$/);
    await expect(page.getByRole("heading", { name: "Sales welcome" })).toBeVisible();

    await page.getByTestId("prompt-write").click();
    await page.getByRole("textbox", { name: "What the AI is told" }).fill("Say hello to {{name}}.");
    await expect(page.getByTestId("prompt-editor")).toContainText("The app fills in: {{name}}");
    await page.getByTestId("prompt-save-draft").click();
    await expect(page.getByTestId("prompt-version")).toContainText("Draft");
    await expect(page.getByTestId("prompt-version")).toContainText("Written by Sam Super");
    await page.getByRole("tab", { name: "Preview" }).click();
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Ana");
    await page.getByRole("button", { name: "See the text" }).click();
    await expect(page.getByTestId("prompt-text")).toContainText("Say hello to Ana.");

    await page.getByTestId("prompt-publish").click();
    await expect(dialogOf(page)).toContainText("everybody who uses the app");
    await dialogOf(page).getByRole("button", { name: "Publish v1" }).click();
    await expect(page.getByTestId("prompt-now-text")).toHaveText("v1 answers everybody.");
    await expect(page.getByTestId("prompt-version")).toContainText("Published by Sam Super");
  });

  test("the test: what changes, how it does, stop it, start another and go back", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, `${LIST}/ai.chat`);
    const now = page.getByTestId("prompt-now-text");
    await expect(now).toHaveText("v5 is on trial with 20% of the people. v4 answers the rest.");
    await expect(page.getByTestId("prompt-results")).toContainText("82%");
    await expect(page.getByTestId("prompt-results")).toContainText("140 votes");
    await expect(page.getByTestId("prompt-results")).toContainText("840 answers");
    await expect(page.getByTestId("prompt-results")).toContainText("1.9 sec");
    const history = page.getByTestId("prompt-versions");
    await expect(history).toContainText("Published by Sofía Núñez, Jan 10, 2026");
    await expect(history).toContainText("Jan 10, 2026 · came with the app");
    const diff = page.getByTestId("prompt-diff");
    await expect(diff.locator('[data-kind="removed"]')).toContainText("Answer in five lines.");
    await expect(diff.locator('[data-kind="added"]')).toContainText("Answer in two lines.");
    await expectNoViolations(page, "one prompt");

    await page.getByTestId("prompt-stop").click();
    await expect(dialogOf(page)).toContainText("The 20% of the people who had v5 go back to v4");
    await dialogOf(page).getByRole("button", { name: "Stop the test" }).click();
    await expect(now).toHaveText("v4 answers everybody.");

    await page.getByTestId("prompt-versions").getByRole("button", { name: "v5" }).click();
    await page.getByTestId("prompt-try").click();
    await dialogOf(page).getByRole("button", { name: "50%" }).click();
    await expectNoViolations(page, "the window of a test");
    await page.getByTestId("prompt-test-start").click();
    await expect(now).toHaveText("v5 is on trial with 50% of the people. v4 answers the rest.");

    await page.getByTestId("prompt-back").click();
    await expect(dialogOf(page)).toContainText("The test of v5 ends");
    await dialogOf(page).getByRole("button", { name: "Back to v3" }).click();
    await expect(now).toHaveText("v3 answers everybody.");
  });

  test("a change of another person is never stepped on", async ({ page, request }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, `${LIST}/ai.chat`);
    await page.getByTestId("prompt-publish-test").click();
    await promptsMock(request, { activate: { key: "ai.chat", version: 3 } });
    await dialogOf(page).getByRole("button", { name: "Publish v5" }).click();
    await expect(dialogOf(page)).toContainText("Another person has just changed");
    await dialogOf(page).getByRole("button", { name: "Cancel" }).click();
    await expect(page.getByTestId("prompt-now-text")).toHaveText("v3 answers everybody.");
  });

  test("what somebody is writing is still there after a reload", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, `${LIST}/support.reply`);
    // The draft asks the app for something the active one does not
    await expect(page.getByTestId("prompt-version")).toContainText("{{tone}}");
    await page.getByTestId("prompt-edit").click();
    const text = page.getByRole("textbox", { name: "What the AI is told" });
    await text.fill("Answer {{customer}} in one line.");
    await page.reload();
    await page.getByTestId("prompt-edit").click();
    await expect(text).toHaveValue("Answer {{customer}} in one line.");
    await expectNoViolations(page, "the editor of a version");
    await page.getByTestId("prompt-save-draft").click();
    await expect(page.getByTestId("prompt-diff")).toContainText("in one line");
  });

  test("nobody else finds these pages", async ({ page }) => {
    await signIn(page, USERS.admin);
    for (const path of [LIST, `${LIST}/ai.chat`, SEARCH]) {
      await open(page, path);
      await expect(page.getByText("You don't have access")).toBeVisible();
    }
  });
});

test.describe("the search by meaning (step 8)", () => {
  test("the index is rebuilt after asking, and the page follows it to the end", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, SEARCH);
    await expect(page.getByTestId("search-model")).toContainText("On your server, free");
    await expect(page.getByTestId("search-ready")).toContainText("12,340");
    await page.getByTestId("search-rebuild").click();
    await expect(dialogOf(page)).toContainText("It deletes no file.");
    await expectNoViolations(page, "the window of the rebuilding");
    await dialogOf(page).getByRole("button", { name: "Rebuild the index" }).click();
    await expect(page.getByTestId("search-progress")).toContainText("4,200 of 12,340 pieces.");
    await expectNoViolations(page, "the search being rebuilt");
    await expect(page.getByTestId("search-progress")).toHaveCount(0, { timeout: 15_000 });
    await expect(page.getByTestId("search-pending")).toContainText("Everything is ready");
  });

  test("a rebuilding that stopped is said without technical words", async ({ page, request }) => {
    await promptsMock(request, { search: { status: "failed", done: 4200 } });
    await signIn(page, USERS.superAdmin);
    await open(page, SEARCH);
    await expect(page.getByText("The last time it stopped halfway")).toBeVisible();
    await expect(page.getByText("INTERNAL-ONLY")).toHaveCount(0);
  });
});

test.describe("on a phone and in every language", () => {
  for (const theme of THEMES) {
    test(`everything fits and can be read, ${theme}`, async ({ page }) => {
      await useTheme(page, theme);
      await page.setViewportSize({ width: 390, height: 844 });
      await signIn(page, USERS.superAdmin);
      for (const path of [LIST, `${LIST}/ai.chat`, `${LIST}/support.reply`, SEARCH]) {
        await open(page, path);
        expect(await overflow(page), path).toBeLessThanOrEqual(0);
        await expectNoViolations(page, `${path} on a phone, ${theme}`);
      }
      await open(page, `${LIST}/ai.chat`);
      await page.getByTestId("prompt-change-test").click();
      await expect(dialogOf(page)).toBeVisible();
      await expectNoViolations(page, `the window of a test on a phone, ${theme}`);
    });
  }

  test("no page is wider than the phone in any language", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.superAdmin);
    for (const language of LANGUAGES) {
      await speak(page, language);
      for (const path of [LIST, `${LIST}/ai.chat`, SEARCH]) {
        await open(page, path);
        expect(await overflow(page), `${path} in ${language}`).toBeLessThanOrEqual(0);
        await expect(page.getByText("aiPrompts.")).toHaveCount(0);
      }
    }
  });
});
