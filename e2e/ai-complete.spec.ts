import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  LANGUAGES,
  THEMES,
  USERS,
  configureMock,
  mockCalls,
  open,
  overflow,
  resetMock,
  signIn,
  speak,
  useTheme,
} from "./helpers";

/** "Complete with AI" (P14) in the notifications of the platform: it proposes, the person decides and saves. */
const aiMock = (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}/__ai`, { data: { on: true, complete: "on", ...data } });

const NEW = "/platform/notification/new";
const panel = (page: Page) => page.getByTestId("ai-complete");
const ready = (page: Page) => page.getByTestId("ai-complete-ready");
const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const box = (page: Page, name: string) => page.getByLabel(name, { exact: true });
const tab = (page: Page, name: string) => page.getByRole("tab", { name: new RegExp(`^${name}`) });
async function propose(page: Page) {
  await button(page, "Complete with AI").click();
  await box(page, "Describe what you need").fill(
    "Welcome the new clients of Panadería Luna and tell them that bread is 10% off this week",
  );
  await button(page, "Write a proposal").click();
  await expect(ready(page)).toBeVisible();
}
const saved = async (request: APIRequestContext) =>
  (await mockCalls(request)).filter((call) => /^\/Notification\/(add|edit)/.test(call.path));

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await page.setViewportSize({ width: 1366, height: 900 });
});

test.describe("a notification written with the AI", () => {
  test("it proposes every language, saves nothing by itself, and is created after accepting", async ({
    page,
    request,
  }) => {
    await aiMock(request);
    await signIn(page, USERS.superAdmin);
    await open(page, NEW);
    await propose(page);
    await expect(ready(page)).toContainText("The AI suggested 5 fields.");
    // The platform pays it
    await expect(ready(page)).not.toContainText("credits");
    await expect(box(page, "Subject")).toHaveValue("Welcome to Panadería Luna");
    await expect(tab(page, "日本語")).toContainText("Suggested by the AI");
    await expect(button(page, "Create")).toBeDisabled();
    expect(await saved(request)).toHaveLength(0);

    await button(page, "Accept all").click();
    await expect(panel(page)).toContainText("nothing is saved yet");
    expect(await saved(request)).toHaveLength(0);
    await tab(page, "Español").click();
    await expect(box(page, "Subject")).toHaveValue("Te damos la bienvenida a Panadería Luna");
    await box(page, "Subject").fill("Te damos la bienvenida");
    // Nobody has to name it; who programs the project may, under the technical details
    await page.getByText("Technical details", { exact: true }).click();
    await box(page, "Name in the code").fill("luna_welcome");
    await button(page, "Create").click();
    await expect(page).toHaveURL(/\/platform\/notification$/);
    // Each of the five languages was saved; the list has one line per notification, in the language of the person
    expect(await saved(request)).toHaveLength(5);
    await expect(page.getByText("Showing 1 to 13 of 13")).toBeVisible();
    await expect(
      page.getByRole("row", { name: /^Welcome to Panadería Luna General In the app and by email/ }),
    ).toBeVisible();
  });

  test("field by field: one is accepted, another one discarded", async ({ page, request }) => {
    await aiMock(request);
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification/2/edit");
    await propose(page);
    await button(page, "Review field by field").click();
    const review = page.getByRole("dialog", { name: "Review what the AI suggested" });
    await expect(review).toContainText("Now it says: Subject 2");
    await expect(review).toContainText("Boas-vindas à Panadería Luna");
    await expectNoViolations(page, "the review of a proposal", true);
    await review.getByRole("button", { name: "Discard", exact: true }).click();
    await review.getByRole("button", { name: "Accept and go on" }).click();
    await page.keyboard.press("Escape");
    // What was discarded is as it was; what was accepted is written and not saved
    await expect(box(page, "Subject")).toHaveValue("Subject 2");
    await expect(box(page, "Message in the app")).toHaveValue("This week bread is 10% off.");
    await button(page, "Discard").click();
    await expect(box(page, "Email message")).toHaveValue("Message 2");
    await expect(tab(page, "Español")).toContainText("not saved");
    expect(await saved(request)).toHaveLength(0);
  });

  test("one button saves every language that changed", async ({ page, request }) => {
    await aiMock(request);
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification/2/edit");
    await propose(page);
    await button(page, "Accept all").click();
    await button(page, "Save everything").click();
    await expect(page.getByText("Everything was saved", { exact: true })).toBeVisible();
    await page.reload();
    await tab(page, "日本語").click();
    await expect(box(page, "Subject")).toHaveValue("Panadería Lunaへようこそ");
  });

  test("in a form of a customer it says what it used", async ({ page, request }) => {
    await aiMock(request, { complete_charged: true });
    await signIn(page, USERS.superAdmin);
    await open(page, NEW);
    await propose(page);
    await expect(ready(page)).toContainText("It used 3 credits.");
  });

  test("without credits it says so and what was written stays", async ({ page, request }) => {
    await aiMock(request, { complete_charged: true, complete_next: "cap" });
    await signIn(page, USERS.superAdmin);
    await open(page, NEW);
    await button(page, "Complete with AI").click();
    await box(page, "Describe what you need").fill("Welcome the new clients");
    await button(page, "Write a proposal").click();
    await expect(panel(page)).toContainText("There are not enough credits left for a proposal.");
    await page.keyboard.press("Escape");
    await expect(box(page, "Describe what you need")).toHaveValue("Welcome the new clients");
    await expect(box(page, "Subject")).toHaveValue("");
  });

  test("with one language, with the plan without it, and with the piece off", async ({
    page,
    request,
  }) => {
    await aiMock(request);
    await configureMock(request, { languages: ["en"] });
    await signIn(page, USERS.superAdmin);
    await open(page, NEW);
    await expect(page.getByRole("tab")).toHaveCount(0);
    await propose(page);
    await expect(box(page, "Subject")).toHaveValue("Welcome to Panadería Luna");

    await configureMock(request, { languages: ["en", "es"] });
    // A form of the platform needs no plan; the one of a customer says which plan has it
    await aiMock(request, { complete: "not_in_plan" });
    await open(page, NEW);
    await expect(button(page, "Complete with AI")).toBeVisible();
    await aiMock(request, { complete: "not_in_plan", complete_charged: true });
    await open(page, NEW);
    await expect(page.getByText("A higher plan can fill this form with AI")).toBeVisible();
    await expect(button(page, "Complete with AI")).toHaveCount(0);

    await aiMock(request, { complete: "off" });
    await open(page, NEW);
    await expect(page.getByTestId("template-creator")).toBeVisible();
    await expect(page.getByText("A higher plan can fill")).toHaveCount(0);
    await expect(button(page, "Complete with AI")).toHaveCount(0);
  });

  test("a name in the code that is taken is refused before anything is written", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, NEW);
    await page.getByText("Technical details", { exact: true }).click();
    await box(page, "Name in the code").fill("notice_02");
    await tab(page, "Español").click();
    await box(page, "Subject").fill("Hola");
    await box(page, "Email message").fill("Hola");
    await tab(page, "English").click();
    await box(page, "Subject").fill("Hello");
    await box(page, "Email message").fill("Hello");
    await button(page, "Create").click();
    await expect(page.getByText("There is already a notification with this code.")).toBeVisible();
    expect(await saved(request)).toHaveLength(0);
  });

  for (const theme of THEMES)
    test(`accessible and whole on a phone, in every language (${theme})`, async ({
      page,
      request,
    }) => {
      test.slow();
      await aiMock(request);
      await useTheme(page, theme);
      await signIn(page, USERS.superAdmin);
      for (const language of LANGUAGES) {
        await page.setViewportSize({ width: 390, height: 844 });
        await open(page, NEW);
        await speak(page, language);
        await panel(page).getByRole("button").first().click();
        await panel(page).getByRole("textbox").fill("Welcome the new clients");
        // "Write a proposal", the first button that is not an (i)
        await panel(page).locator("button:not([data-info-tip])").first().click();
        await expect(ready(page)).toBeVisible();
        await expectNoViolations(page, `a proposal (${language})`);
        expect(await overflow(page)).toBe(0);
        await panel(page).locator("[data-ai-next]").click();
        const review = page.getByRole("dialog");
        await expect(review).toBeVisible();
        const place = await review.boundingBox();
        expect(place?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((place?.x ?? 0) + (place?.width ?? 999)).toBeLessThanOrEqual(390);
        await page.keyboard.press("Escape");
      }
    });
});
