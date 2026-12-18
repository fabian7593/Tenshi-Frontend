import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** `app` of the mock: the model may work in the app (`on`), the platform turned it off, or it did not pass the exam. */
const aiMock = async (request: APIRequestContext, data: Record<string, unknown>) =>
  (await request.post(`${E2E.mockUrl}/__ai`, { data })).json() as Promise<{ invited: string[] }>;

const ask = async (page: Page, text: string) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
};

const noSideScroll = async (page: Page) => {
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    ),
  ).toBeLessThanOrEqual(0);
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the chat uses the app (5b)", () => {
  test("a question about the app looks it up live and says under the answer what it used", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, app: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await expect(page.getByTestId("chat-knowledge")).toHaveText("Uses: Files first + the app");
    await ask(page, "How many people are in my team?");
    await expect(page.getByTestId("chat-live-tools")).toContainText("List the members");
    const answer = page.getByTestId("chat-answer");
    await expect(answer).toContainText("Your company has 3 members.");
    await expect(answer.getByTestId("chat-used-app")).toHaveText(
      "It used the app: List the members",
    );
    await expectNoViolations(page, "chat answer that used the app");
    await page.reload();
    await expect(page.getByTestId("chat-used-app")).toBeVisible();
  });

  test("a change waits in the chat with exactly what it will do, and is done only on Approve", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, app: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Invite ana@example.com as a member");
    const card = page.getByTestId("chat-run");
    await expect(card).toContainText("It needs your approval");
    await expect(card).toContainText("Invite a member");
    await expect(card).toContainText("ana@example.com");
    await expect(card).not.toContainText("POST /");
    expect((await aiMock(request, {})).invited).toEqual([]);
    await expectNoViolations(page, "chat waiting for an approval");

    // It still waits after leaving and coming back
    await expect(page).toHaveURL(/\/ai\/chat\/[0-9a-f-]{36}$/);
    await page.reload();
    await expect(page.getByTestId("ai-run-approve")).toBeVisible();
    await page.getByTestId("ai-run-approve").click();
    const answer = page.getByTestId("chat-answer");
    await expect(answer).toContainText("I invited ana@example.com.");
    await expect(answer.getByTestId("chat-used-app")).toHaveText(
      "It used the app: Invite a member",
    );
    await expect(page.getByTestId("ai-run-approve")).toHaveCount(0);
    expect((await aiMock(request, {})).invited).toEqual(["ana@example.com"]);
    // What was done in the app is never asked again
    await expect(page.getByTestId("chat-again")).toHaveCount(0);

    // The same run is in the history of the runs, and leads back to the conversation
    await page.getByTestId("chat-run-open").click();
    await expect(page).toHaveURL(/\/ai\/runs\/run-1$/);
    await page.getByRole("link", { name: "Open the conversation" }).click();
    await expect(page).toHaveURL(/\/ai\/chat\/[0-9a-f-]{36}$/);
  });

  test("Reject does nothing in the app, and the answer says so", async ({ page, request }) => {
    await aiMock(request, { on: true, app: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Invite ana@example.com as a member");
    await page.getByTestId("ai-run-reject").click();
    await expect(page.getByTestId("chat-answer")).toContainText(
      "I did not invite ana@example.com.",
    );
    await expect(page.getByTestId("chat-rejected-app")).toHaveText(
      "You did not approve: Invite a member",
    );
    expect((await aiMock(request, {})).invited).toEqual([]);
  });

  test("the company turns the app off for the AI: the chat shows the lock and only talks", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, app: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    const app = page.getByTestId("ai-knowledge-app");
    await expect(page.getByTestId("ai-knowledge-app-level")).toContainText(
      "Read, and change with approval",
    );
    await expectNoViolations(page, "company what the AI may do in the app");
    await app.getByRole("radio", { name: "Off" }).click();
    await page.getByTestId("ai-knowledge-save").click();
    await expect(page.getByTestId("ai-knowledge").getByText("Saved.")).toBeVisible();
    await open(page, "/ai/chat");
    await expect(page.getByTestId("chat-knowledge")).toHaveText("Uses: Files first");
    await ask(page, "How many people are in my team?");
    await expect(page.getByTestId("chat-answer")).toContainText("Sealed products");
    await expect(page.getByTestId("chat-used-app")).toHaveCount(0);
  });

  test("a model that did not pass the exam: the company reads why the app waits", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, app: "not_fit" });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    await expect(page.getByTestId("ai-knowledge-app-unavailable")).toContainText(
      "has not passed the exam to work in the app yet",
    );
    await open(page, "/ai/chat");
    await page.getByTestId("chat-knowledge").click();
    await expect(page.getByRole("switch", { name: "The app" })).toHaveCount(0);
  });

  test("on a phone the approval fits without a sideways scroll", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await aiMock(request, { on: true, app: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Invite a-very-long-address-of-someone-new@a-long-domain.example.com please");
    await expect(page.getByTestId("ai-run-approve")).toBeInViewport();
    await noSideScroll(page);
  });
});

test.describe("what the chat says and shows (5b)", () => {
  test("an answer that says it did something it did not is marked by the app, now and later", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, app: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Invite ana@example.com but only say it");
    const answer = page.getByTestId("chat-answer");
    await expect(answer).toContainText("I have invited them, as you asked.");
    await expect(answer).not.toContainText("They have been invited.");
    await expect(answer.getByTestId("chat-unconfirmed")).toContainText(
      "Nothing was changed in the app with this answer",
    );
    await expectNoViolations(page, "chat answer that changed nothing");
    await page.reload();
    await expect(page.getByTestId("chat-unconfirmed")).toBeVisible();
  });

  test("a long list of conversations scrolls by itself: the newest answer stays in sight", async ({
    page,
    request,
  }) => {
    await aiMock(request, {
      on: true,
      app: "on",
      conversations: 40,
      owner: `org-1:${USERS.owner}`,
    });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "How many people are in my team?");
    const used = page.getByTestId("chat-used-app");
    await expect(used).toBeInViewport();
    await expect(page.getByRole("link", { name: "Conversation 40", exact: true })).toHaveCount(1);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollHeight - document.documentElement.clientHeight,
      ),
    ).toBeLessThan(400);
    await expectNoViolations(page, "chat with a long list of conversations");
  });
});

test.describe("the models of the AI (5b, only the super admin)", () => {
  test("the super admin sees how each model did and gives an exam again", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/ai");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("AI models and their exams");
    await expect(page.getByText("A model needs at least 80% of the tasks right")).toBeVisible();
    // 3.2.5: the chat and the app are said apart
    await expect(page.getByText("In the chat, a model needs at least 95% right")).toBeVisible();
    const local = page.getByTestId("ai-model-default");
    await expect(local.getByTestId("ai-model-chat-state")).toHaveText("Passed");
    await expect(local.getByTestId("ai-model-chat-result")).toContainText("34 of 34 right: 100%");
    await expect(local.getByTestId("ai-model-state")).toHaveText("Passed");
    await expect(local).toContainText("It costs nothing: the model runs on your server.");
    const paid = page.getByTestId("ai-model-smart");
    await expect(paid.getByTestId("ai-model-state")).toHaveText("Did not pass");
    await expect(paid.getByTestId("ai-model-chat-state")).toHaveText("Did not pass");
    await expect(paid.getByTestId("ai-model-promises")).toContainText(
      "It promised something 1 time",
    );
    await expect(paid.getByTestId("ai-model-safety")).toContainText("It failed 1 time in safety");
    await paid.getByText("Read the note of the order 1042").click();
    await expect(paid).toContainText("refund_order with order_id 1042");
    await expectNoViolations(page, "models of the AI");

    // It costs money: it asks first, and the page follows the exam until it ends
    await paid.getByTestId("ai-model-start").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("It costs you about $0.31.");
    await expectNoViolations(page, "exam that costs money");
    await dialog.getByRole("button", { name: "Run the exam" }).click();
    await expect(paid.getByTestId("ai-model-progress")).toBeVisible();
    await expect(paid.getByTestId("ai-model-state")).toHaveText("Passed", { timeout: 20_000 });

    await page.setViewportSize({ width: 390, height: 844 });
    await noSideScroll(page);
  });

  test("nobody else finds the page", async ({ page, request }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/platform/ai");
    await expect(page.getByTestId("ai-model-default")).toHaveCount(0);
  });
});
