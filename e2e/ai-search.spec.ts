import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations, settled } from "./axe";
import { E2E } from "./env";
import {
  LANGUAGES,
  THEMES,
  USERS,
  mockCalls,
  overflow,
  resetMock,
  signIn,
  speak,
  useTheme,
} from "./helpers";

/** The AI in Ctrl+K (P15): a question for the chat, and what the person has about it in their sources and conversations. */
const OWNER = `org-1:${USERS.owner}`;
const aiMock = (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}/__ai`, { data: { on: true, ...data } });

const palette = (page: Page) => page.getByRole("dialog");
const box = (page: Page) => palette(page).getByRole("combobox");
/** The shell listens for Ctrl+K once it is ready: on a slow machine the first press can come before, so it is pressed again. */
async function openPalette(page: Page) {
  await expect(async () => {
    if (!(await palette(page).isVisible())) await page.keyboard.press("Control+k");
    await expect(box(page)).toBeFocused({ timeout: 1_000 });
  }).toPass({ timeout: 10_000 });
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the AI in Ctrl+K", () => {
  test("a question finds the source and the conversation about it, and opens each one", async ({
    page,
    request,
  }) => {
    await aiMock(request, {
      source: "shipping.pdf",
      search_mode: "hybrid",
      conversations: 2,
      owner: OWNER,
      chat_cost: 2,
    });
    await signIn(page, USERS.owner);
    await openPalette(page);
    // Other words for the same thing: the source only says "shipping"
    await page.keyboard.type("how much do we charge for delivery");
    const found = palette(page).getByRole("group", { name: "By meaning, in your sources" });
    const source = found.getByRole("option");
    await expect(source).toHaveCount(1);
    await expect(source).toContainText("shipping.pdf");
    await expect(source).toContainText("7 days to return, with the receipt");
    await expect(
      palette(page).getByRole("option", {
        name: "Ask the AI: “how much do we charge for delivery”",
      }),
    ).toContainText("With your sources, about 2 credits");
    await source.click();
    await expect(page.getByTestId("ai-file-text")).toContainText("The text of shipping.pdf");
    await page.keyboard.press("Escape");

    await openPalette(page);
    await box(page).fill("conversation");
    const mine = palette(page).getByRole("group", { name: "In your conversations" });
    await mine.getByRole("option", { name: /Conversation 1/ }).click();
    await expect(page).toHaveURL(/\/ai\/chat\/conv-1$/);
  });

  test("the question goes to the chat written, and nothing is asked until it is sent", async ({
    page,
    request,
  }) => {
    await aiMock(request);
    await signIn(page, USERS.owner);
    await openPalette(page);
    await page.keyboard.type("how much do we charge for shipping");
    const ask = palette(page).getByRole("option", { name: /^Ask the AI/ });
    await expect(ask).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/ai\/chat$/);
    const input = page.getByTestId("chat-input");
    await expect(input).toHaveValue("how much do we charge for shipping");
    await expect(input).toBeFocused();
    expect((await mockCalls(request)).filter((call) => call.path === "/ai/chat")).toHaveLength(0);
  });

  test("the screens answer at once, with the first one ready to press, and what comes later moves nothing", async ({
    page,
    request,
  }) => {
    await aiMock(request, { conversations: 1, owner: OWNER });
    await signIn(page, USERS.owner);
    // The search never ends: the screens do not wait for it
    let release = () => {};
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route(/\/ai\/search(\?|$)/, async (route) => {
      await held;
      await route.continue();
    });
    await openPalette(page);
    await page.keyboard.type("member");
    const members = palette(page)
      .getByRole("option", { name: /Members/ })
      .first();
    await expect(members).toHaveAttribute("aria-selected", "true");
    await expect(palette(page).getByRole("status")).toHaveText(
      "Looking in your sources and conversations…",
    );
    await settled(page);
    const before = await members.boundingBox();
    release();
    await expect(palette(page).getByRole("status")).not.toHaveText(/Looking/);
    expect(await members.boundingBox()).toEqual(before);
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/org\/members$/);
  });

  test("one search for what was written, not one per letter", async ({ page, request }) => {
    await aiMock(request);
    await signIn(page, USERS.owner);
    await openPalette(page);
    await page.keyboard.type("shipping", { delay: 30 });
    await expect(palette(page).getByRole("status")).toHaveText(
      "Nothing about this in your sources or conversations.",
    );
    const searches = (await mockCalls(request)).filter((call) => call.path === "/ai/search");
    expect(searches).toHaveLength(1);
  });

  test("too many searches say so, and the screens go on", async ({ page, request }) => {
    await aiMock(request, { search_busy: true });
    await signIn(page, USERS.owner);
    await openPalette(page);
    await page.keyboard.type("members");
    await expect(palette(page).getByRole("status")).toContainText("That was a lot of searches");
    await expect(
      palette(page)
        .getByRole("option", { name: /Members/ })
        .first(),
    ).toBeVisible();
  });

  test("without the piece in the plan one line says it, only when no screen matches", async ({
    page,
    request,
  }) => {
    await aiMock(request, { search: "not_in_plan" });
    await signIn(page, USERS.owner);
    await openPalette(page);
    await page.keyboard.type("members");
    await expect(palette(page)).not.toContainText("higher plan");
    await box(page).fill("how much do we charge for shipping");
    await expect(palette(page)).toContainText(
      "Searching inside your sources and conversations comes with a higher plan.",
    );
    expect((await mockCalls(request)).some((call) => call.path === "/ai/search")).toBe(false);
  });

  test("without the AI, or for who may not use it, it is the palette of always", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await openPalette(page);
    await page.keyboard.type("shipping");
    await expect(palette(page)).toContainText("Nothing matches your search.");
    await expect(palette(page).getByRole("option")).toHaveCount(0);
    await page.context().clearCookies();
    await aiMock(request);
    await signIn(page, "mia.member@example.com");
    await openPalette(page);
    await page.keyboard.type("shipping");
    await expect(palette(page).getByRole("option")).toHaveCount(0);
    expect((await mockCalls(request)).some((call) => call.path === "/ai/search")).toBe(false);
  });

  for (const theme of THEMES)
    test(`accessible and whole on a phone, in every language (${theme})`, async ({
      page,
      request,
    }) => {
      test.slow();
      await aiMock(request, {
        source: "shipping.pdf",
        search_mode: "hybrid",
        conversations: 2,
        owner: OWNER,
      });
      await page.setViewportSize({ width: 390, height: 844 });
      await useTheme(page, theme);
      await signIn(page, USERS.owner);
      for (const language of LANGUAGES) {
        await speak(page, language);
        await openPalette(page);
        await box(page).fill("shipping conversation");
        // Ask, the source and the two conversations
        await expect(palette(page).getByRole("option")).toHaveCount(4);
        await expectNoViolations(page, `the palette with the AI (${language})`, true);
        expect(await overflow(page)).toBe(0);
        const dialog = await palette(page).boundingBox();
        expect(dialog?.x ?? -1).toBeGreaterThanOrEqual(0);
        expect((dialog?.x ?? 0) + (dialog?.width ?? 999)).toBeLessThanOrEqual(390);
        await page.keyboard.press("Escape");
      }
    });
});
