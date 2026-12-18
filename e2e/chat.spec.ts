import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, resetMock, signIn, useTheme } from "./helpers";

/** What the mock does next with the AI: `on` turns the module on, `chat` (`ok`, `cap`, `slow`) answers the questions. */
const aiMock = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__ai`, { data });
const wallet = (request: APIRequestContext, balance: number) =>
  request.post(`${E2E.mockUrl}/__credits`, {
    data: { on: true, owner: "organization:org-1", balance },
  });

const ask = async (page: Page, text: string) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the chat of the AI (/ai/chat)", () => {
  test("without the module ai there is no Chat in the menu and the page is a 404", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "Chat", exact: true })).toHaveCount(0);
    const response = await page.goto("/ai/chat");
    expect(response?.status()).toBe(404);
  });

  test("a member without the permission of the AI has no Chat and no access", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, "mia.member@example.com");
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "Chat", exact: true })).toHaveCount(0);
    await open(page, "/ai/chat");
    await expect(page.getByText("You don't have access")).toBeVisible();
    await expect(page.getByTestId("chat")).toHaveCount(0);
  });

  test("the answer comes live, says what it cost and its sources, and the conversation keeps its address", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await wallet(request, 50);
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await page.getByRole("link", { name: "Chat", exact: true }).first().click();
    await expect(page).toHaveURL(/\/ai\/chat$/);
    await expect(page.getByText("Ask the AI")).toBeVisible();
    await expect(page.getByTestId("chat-available")).toHaveText("You have 50 credits left (100%)");

    await ask(page, "Can fresh bread be returned?");
    const answer = page.getByTestId("chat-answer");
    await expect(answer).toContainText("Fresh bread has no returns.");
    await expect(answer.getByTestId("chat-cite")).toHaveText("1");
    await expect(answer).toContainText("[1] Returns policy");
    await expect(page.getByTestId("chat-cost")).toHaveText("3 credits");
    await expect(page.getByTestId("chat-available")).toHaveText("You have 47 credits left (94%)");
    await expect(page).toHaveURL(/\/ai\/chat\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId("chat-row")).toHaveText("Can fresh bread be returned?");

    // Read again from the backend: the same conversation, with its cost and why it cost that
    await page.reload();
    await expect(page.getByTestId("chat-answer")).toContainText("Fresh bread has no returns.");
    await expect(page.getByTestId("chat-cost")).toHaveText("3 credits");
    await page.getByRole("button", { name: "Why it cost this" }).click();
    await expect(page.getByTestId("chat-cost-why")).toContainText("It read 120 tokens");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-row")).toHaveAttribute("aria-current", "page");
  });

  test("another answer takes the place of the last one, and a vote is saved", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Which returns apply?");
    await expect(page.getByTestId("chat-answer")).toContainText("Fresh bread");
    await ask(page, "And sealed products?");
    await expect(page.getByTestId("chat-answer")).toHaveCount(2);
    // Only the last answer may be asked again
    await expect(page.getByTestId("chat-again")).toHaveCount(1);
    await page.getByTestId("chat-again").click();
    await expect(page.getByTestId("chat-answer").last()).toContainText("Another answer");
    await expect(page.getByTestId("chat-answer")).toHaveCount(2);
    await expect(page.getByTestId("chat-cost").last()).toHaveText("2 credits");

    await page.getByTestId("chat-not-useful").last().click();
    const dialog = page.getByRole("dialog", { name: "What was wrong with the answer?" });
    await dialog.getByRole("radio", { name: "It is incomplete" }).click();
    await dialog.getByTestId("chat-feedback-comment").fill("It missed the frozen bread.");
    await dialog.getByTestId("chat-feedback-send").click();
    await expect(page.getByText("Thanks for telling us", { exact: true })).toBeVisible();
    await expect(page.getByTestId("chat-not-useful").last()).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    await page.reload();
    await expect(page.getByTestId("chat-answer")).toHaveCount(2);
    await expect(page.getByTestId("chat-answer").last()).toContainText("Another answer");
  });

  test("stop keeps what was written, marked as stopped", async ({ page, request }) => {
    await aiMock(request, { on: true, chat: "slow" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Write a long answer");
    await expect(page.getByTestId("chat-live")).toContainText("Line 2 of a long answer.");
    await page.getByTestId("chat-stop").click();
    await expect(page.getByTestId("chat-live")).toHaveCount(0);
    await expect(page.getByTestId("chat-stopped")).toHaveText("Stopped");
    await expect(page.getByTestId("chat-cost")).toHaveText("1 credit");
    await page.reload();
    await expect(page.getByTestId("chat-stopped")).toHaveText("Stopped");
    await expect(page.getByTestId("chat-answer")).toContainText("Line 1 of a long answer.");
  });

  test("a person who leaves finds the question answering and then its answer, and it is not asked twice", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, chat: "slow" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Write a long answer");
    await expect(page.getByTestId("chat-live")).toContainText("Line 2 of a long answer.");

    // "New conversation": empty, and the one before is in the list, answering
    await page.getByTestId("chat-new").click();
    await expect(page.getByTestId("chat-question")).toHaveCount(0);
    await expect(page.getByTestId("chat-row-answering")).toHaveCount(1);
    // The same question again: it opens the conversation that answers it
    await ask(page, "Write a long answer");
    await expect(page).toHaveURL(/\/ai\/chat\/[0-9a-f-]{36}$/);
    await expect(page.getByTestId("chat-question")).toHaveText("Write a long answer");
    await expect(page.getByTestId("chat-live")).toBeVisible();
    await expect(page.getByTestId("chat-row")).toHaveCount(1);

    // Another screen and back: the whole answer is there, once
    await open(page, "/org/members");
    await open(page, "/ai/chat");
    await page.getByTestId("chat-row").click();
    await expect(page.getByTestId("chat-answer")).toContainText("Line 40 of a long answer.", {
      timeout: 20_000,
    });
    await expect(page.getByTestId("chat-answer")).toHaveCount(1);
    await expect(page.getByTestId("chat-row-answering")).toHaveCount(0);
  });

  test("a monthly cap used up opens the sheet with its reason and gives the question back", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, chat: "cap" });
    await wallet(request, 50);
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "One more question");
    const sheet = page.getByRole("dialog", { name: "You reached this month's AI cap" });
    await expect(sheet).toBeVisible();
    await expect(sheet.getByTestId("need-cap-bar")).toBeVisible();
    await expect(sheet.getByRole("link", { name: "Change the caps" })).toHaveAttribute(
      "href",
      "/org/ai",
    );
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-input")).toHaveValue("One more question");
    await expect(page.getByTestId("chat-question")).toHaveCount(0);
  });

  test("a conversation is renamed and deleted from its menu", async ({ page, request }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Prices of December");
    await expect(page.getByTestId("chat-answer")).toBeVisible();

    await page.getByTestId("chat-row-menu").click();
    await page.getByRole("menuitem", { name: "Rename" }).click();
    await page.getByTestId("chat-rename-input").fill("December prices");
    await page.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Conversation renamed", { exact: true })).toBeVisible();
    await expect(page.getByTestId("chat-row")).toHaveText("December prices");

    await page.getByTestId("chat-row-menu").click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page).toHaveURL(/\/ai\/chat$/);
    await expect(page.getByTestId("chat-row")).toHaveCount(0);
    await expect(page.getByText("Your conversations will be here.")).toBeVisible();
  });

  test("when the app shows its models, the person picks one and sees what it costs", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, picker: "models" });
    await wallet(request, 50);
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    const picker = page.getByRole("combobox", { name: "Model" });
    await expect(picker).toHaveText("Fast · ×1");
    await picker.click();
    // The one the plan does not open is not offered
    await expect(page.getByRole("option")).toHaveText(["Fast · ×1", "Deep thinking · ×4"]);
    await page.getByRole("option", { name: "Deep thinking" }).click();
    await page.getByRole("button", { name: "What ×1 and ×4 mean" }).click();
    await expect(page.getByText("×4 spends about four times the credits of ×1")).toBeVisible();
    await page.keyboard.press("Escape");
    await ask(page, "Can fresh bread be returned?");
    await expect(page.getByTestId("chat-answer")).toContainText("Fresh bread");
    const state = (await (await aiMock(request, {})).json()) as { asked: unknown };
    expect(state.asked).toEqual({ tier: null, model: "deep" });
  });

  for (const theme of THEMES) {
    test(`the chat passes axe (${theme})`, async ({ page, request }) => {
      await aiMock(request, { on: true });
      await wallet(request, 50);
      await useTheme(page, theme);
      await signIn(page, USERS.owner);
      await open(page, "/ai/chat");
      await ask(page, "Which returns apply?");
      await expect(page.getByTestId("chat-answer")).toContainText("Fresh bread");
      await expectNoViolations(page, `ai chat ${theme}`);
    });
  }
});
