import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { E2E } from "./env";
import { USERS, mockCalls, open, resetMock, signIn } from "./helpers";

/**
 * Phase 4 (spec 130, 5.9): the memory across conversations. "What the AI remembers" in the account (the switch, the list,
 * "Change", "Delete", "Delete everything"), the switch of the company in the page of its AI, and in the chat "Remember
 * this", "Do not use the memory in this chat" and the line "Remembered: …" with "Undo". Without the memory, nothing of it.
 */

const aiMock = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__ai`, { data });
const memoryMock = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__memory`, { data });

const OWNER_SPACE = { email: USERS.owner, organization: "org-1" };

const ask = async (page: Page, text: string) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
};

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

/**
 * The live answer of the chat as the backend writes it when the memory says something: the web route is answered in the
 * browser, with the `memory` of the answer the backend would add.
 */
async function answerWithMemory(
  page: Page,
  answer: string,
  memory: Record<string, unknown>,
  messageId = 900,
): Promise<void> {
  await page.route(/\/ai\/chat\/stream$/, async (route: Route) => {
    const body = route.request().postDataJSON() as Record<string, unknown>;
    const conversationId = String(body.conversationId ?? body.newConversationId);
    await route.fulfill({
      status: 200,
      headers: { "content-type": "text/event-stream; charset=utf-8" },
      body:
        sse("start", { conversation_id: conversationId }) +
        sse("delta", { text: answer }) +
        sse("done", {
          conversation_id: conversationId,
          message_id: messageId,
          answer,
          finish_reason: "stop",
          credits: 1,
          citations: [],
          knowledge: [],
          memory: { active: true, used: 0, saved: [], refused: null, pending: false, ...memory },
        }),
    });
  });
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the memory across conversations", () => {
  test("with the memory off there is no page and nothing of it in the chat", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    // The mode of the platform is off: the permission is there, and the backend answers 404
    await memoryMock(request, { on: true, mode: "off" });
    await signIn(page, USERS.owner);
    const response = await page.goto("/account/memory");
    expect(response?.status()).toBe(404);
    await open(page, "/ai/chat");
    await expect(page.getByTestId("chat")).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Do not use the memory in this chat" }),
    ).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Remember this" })).toHaveCount(0);
  });

  test("without the permission the page says there is no access", async ({ page, request }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/account/memory");
    await expect(page.getByText("You don't have access")).toBeVisible();
  });

  test("the account tab: turn it on, add, refuse private data, change, delete one and everything", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await memoryMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/account/memory");
    await expect(page.getByRole("heading", { name: "What the AI remembers" })).toBeVisible();
    await expect(page.getByText("The AI does not remember anything about you yet")).toBeVisible();
    await expect(page.getByText("it is never shared with other people or companies")).toBeVisible();
    // Off until the person turns it on: nothing can be added yet
    const memorySwitch = page.getByRole("switch", { name: "Let the AI remember things about me" });
    await expect(memorySwitch).toHaveAttribute("aria-checked", "false");
    await expect(page.getByTestId("memory-add")).toHaveCount(0);
    await memorySwitch.click();
    await expect(memorySwitch).toHaveAttribute("aria-checked", "true");

    await page.getByTestId("memory-add").click();
    await page.getByTestId("memory-text").fill("My password is hunter22");
    await page.getByTestId("memory-save").click();
    await expect(page.getByRole("dialog")).toContainText("the AI never keeps that");
    await page.getByTestId("memory-text").fill("I prefer short answers");
    await page.getByTestId("memory-save").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("memory-item")).toHaveCount(1);
    await expect(page.getByTestId("memory-item")).toContainText("I prefer short answers");
    await expect(page.getByTestId("memory-item")).toContainText("You asked");
    await expect(page.getByTestId("memory-count")).toHaveText("1 of 50");

    await page.getByTestId("memory-edit").click();
    await page.getByTestId("memory-text").fill("I prefer short answers in bullet points");
    await page.getByTestId("memory-save").click();
    await expect(page.getByTestId("memory-item")).toContainText("in bullet points");
    await expect(page.getByTestId("memory-item")).toContainText("You changed it");

    await page.getByTestId("memory-add").click();
    await page.getByTestId("memory-text").fill("I work in sales");
    await page.getByTestId("memory-save").click();
    await expect(page.getByTestId("memory-item")).toHaveCount(2);

    // Delete one asks first
    await page.getByTestId("memory-delete").first().click();
    await expect(page.getByRole("dialog", { name: "Delete this memory?" })).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("memory-item")).toHaveCount(1);

    // Read again from the backend: it is kept
    await page.reload();
    await expect(page.getByTestId("memory-item")).toHaveCount(1);

    await page.getByTestId("memory-delete-all").click();
    await expect(
      page.getByRole("dialog", { name: "Delete everything the AI remembers?" }),
    ).toBeVisible();
    await page.getByRole("dialog").getByRole("button", { name: "Delete everything" }).click();
    await expect(page.getByText("The AI does not remember anything about you yet")).toBeVisible();
  });

  test("the company turns it off for everybody; the person keeps what is theirs and is told", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await memoryMock(request, {
      on: true,
      person: [OWNER_SPACE],
      items: [{ ...OWNER_SPACE, texts: ["I prefer short answers"] }],
    });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    const card = page.getByTestId("company-memory");
    await expect(card).toContainText("Memory across conversations");
    await expect(card).toContainText("not even you, can read it");
    const companySwitch = card.getByRole("switch", { name: "Let people use the memory" });
    await expect(companySwitch).toHaveAttribute("aria-checked", "true");
    await companySwitch.click();
    await expect(companySwitch).toHaveAttribute("aria-checked", "false");

    await open(page, "/account/memory");
    await expect(page.getByTestId("memory-company-off")).toBeVisible();
    await expect(page.getByTestId("memory-item")).toContainText("I prefer short answers");
    await expect(page.getByTestId("memory-add")).toBeDisabled();
    expect(
      (await mockCalls(request)).filter(
        (call) => call.path === "/ai/memory/company" && call.method === "PUT",
      ),
    ).toHaveLength(1);
  });

  test("a member keeps a memory of their own, and the switch of the company is not theirs", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await memoryMock(request, {
      on: true,
      person: [{ email: "mia.member@example.com", organization: "org-1" }],
    });
    await signIn(page, "mia.member@example.com");
    await open(page, "/account/memory");
    await expect(page.getByTestId("memory-page")).toBeVisible();
    await expect(
      page.getByRole("switch", { name: "Let the AI remember things about me" }),
    ).toHaveAttribute("aria-checked", "true");
    await open(page, "/org/ai");
    await expect(page.getByTestId("company-memory")).toHaveCount(0);
    expect(
      (await mockCalls(request)).filter((call) => call.path === "/ai/memory/company"),
    ).toHaveLength(0);
  });

  test("in the chat: Remember this on a question, and the line of what an answer kept with Undo", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await memoryMock(request, {
      on: true,
      person: [OWNER_SPACE],
      items: [{ ...OWNER_SPACE, texts: ["I prefer answers in Spanish"] }],
    });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Can fresh bread be returned?");
    await expect(page.getByTestId("chat-answer")).toContainText("Fresh bread has no returns.");

    // "Remember this" starts from the question; the person keeps the fact
    await page.getByTestId("chat-question").hover();
    await page.getByTestId("chat-question").getByRole("button", { name: "Remember this" }).click();
    const dialog = page.getByRole("dialog", { name: "Remember this" });
    await expect(dialog.getByTestId("memory-text")).toHaveValue("Can fresh bread be returned?");
    await dialog.getByTestId("memory-text").fill("I buy bread on Mondays");
    await dialog.getByTestId("memory-save").click();
    await expect(page.getByText("Remembered: I buy bread on Mondays").first()).toBeVisible();

    // The backend says what the next answer kept ("Remember that…" in the question): the chat shows it with Undo
    await answerWithMemory(page, "Noted.", {
      saved: [{ id: 1, text: "I prefer answers in Spanish" }],
    });
    await ask(page, "Remember that I prefer answers in Spanish");
    const line = page.getByTestId("chat-memory-saved");
    await expect(line).toContainText("Remembered: I prefer answers in Spanish");
    await line.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByTestId("chat-memory-undone")).toHaveText(
      "Forgotten: I prefer answers in Spanish",
    );

    await open(page, "/account/memory");
    await expect(page.getByTestId("memory-item")).toHaveCount(1);
    await expect(page.getByTestId("memory-item")).toContainText("I buy bread on Mondays");
  });

  test("a refusal says why, and the automatic mode says what it kept and what it cost", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await memoryMock(request, {
      on: true,
      mode: "automatic",
      person: [OWNER_SPACE],
      answers: [
        { ...OWNER_SPACE, messageId: 901, polls: 1, credits: 2, texts: ["Works in sales"] },
      ],
    });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await answerWithMemory(page, "I cannot keep that.", { refused: "sensitive" }, 900);
    await ask(page, "Remember that my password is hunter22");
    await expect(page.getByTestId("chat-memory-refused")).toContainText(
      "Not remembered. It looks like private data",
    );

    await page.unroute(/\/ai\/chat\/stream$/);
    await answerWithMemory(page, "Here is the plan.", { pending: true }, 901);
    await ask(page, "Plan my week in sales");
    await expect(page.getByText("Looking for something to remember…")).toBeVisible();
    await expect(page.getByTestId("chat-memory-saved")).toContainText("Remembered: Works in sales");
    await expect(page.getByTestId("chat-memory-cost")).toHaveText("Remembering cost 2 credits");
  });

  test("a private chat tells the backend before its first question and offers nothing to remember", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await memoryMock(request, { on: true, person: [OWNER_SPACE] });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    const toggle = page.getByRole("button", { name: "Do not use the memory in this chat" });
    await expect(toggle).toHaveAttribute("aria-pressed", "false");
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
    await expect(page.getByTestId("chat-private")).toHaveText("Private chat");
    await ask(page, "Can fresh bread be returned?");
    await expect(page.getByTestId("chat-answer")).toContainText("Fresh bread has no returns.");
    const told = (await mockCalls(request)).filter(
      (call) => call.method === "PUT" && call.path.startsWith("/ai/memory/chats/"),
    );
    expect(told).toHaveLength(1);
    await expect(page.getByRole("button", { name: "Remember this" })).toHaveCount(0);
    // Opened again, it is still private
    await page.reload();
    await expect(page.getByTestId("chat-private")).toHaveText("Private chat");
  });

  test("without companies the memory is of the account, and works the same", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await memoryMock(request, {
      on: true,
      person: [{ email: USERS.client }],
      items: [{ email: USERS.client, texts: ["I am a client of the bakery"] }],
    });
    await signIn(page, USERS.client);
    await open(page, "/account/memory");
    await expect(page.getByText("Only you see them.")).toBeVisible();
    await expect(page.getByTestId("memory-item")).toContainText("I am a client of the bakery");
    await expect(page.getByTestId("memory-company-off")).toHaveCount(0);
  });

  test("on a phone the tab fits and its buttons can be pressed", async ({ page, request }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await aiMock(request, { on: true });
    await memoryMock(request, {
      on: true,
      person: [OWNER_SPACE],
      items: [
        { ...OWNER_SPACE, texts: ["A rather long memory that has to wrap on a small screen"] },
      ],
    });
    await signIn(page, USERS.owner);
    await open(page, "/account/memory");
    await expect(page.getByTestId("memory-item")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
    await page.getByTestId("memory-edit").click();
    await expect(page.getByRole("dialog", { name: "Change a memory" })).toBeVisible();
  });
});
