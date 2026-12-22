import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { LANGUAGES, USERS, open, overflow, resetMock, signIn, speak } from "./helpers";

/** 5c, the tasks in cards: `tasks` of the mock turns the piece on; `app` says whether the model may work in the app. */
const aiMock = async (request: APIRequestContext, data: Record<string, unknown>) =>
  (await request.post(`${E2E.mockUrl}/__ai`, { data })).json() as Promise<{ invited: string[] }>;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await aiMock(request, { on: true, agents: "on", app: "on", tasks: "on" });
});

test.describe("the tasks in cards (5c)", () => {
  test("a card of the empty chat runs with one click, and the question shows its title", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    const cards = page.getByTestId("chat-tasks");
    await expect(cards.getByRole("button")).toHaveCount(3);
    await expectNoViolations(page, "empty chat with tasks");
    await cards.getByRole("button", { name: /My team at a glance/ }).click();
    await expect(page.getByTestId("chat-answer")).toContainText("Your company has 3 members.");
    const question = page.getByTestId("chat-question");
    await expect(question).toContainText("My team at a glance");
    await expect(question.getByText("Who is in the team?")).toBeHidden();
    await question.getByRole("button", { name: "See the text" }).click();
    await expect(question.getByText("Who is in the team?")).toBeVisible();
    await expect(page.getByTestId("chat-title")).toHaveText("My team at a glance");
    await expectNoViolations(page, "question of a task");
    await page.reload();
    await expect(page.getByTestId("chat-task")).toContainText("My team at a glance");
  });

  test("a task that changes something asks for its blanks and waits for the approval", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("task-card-invite-person").click();
    const dialog = page.getByRole("dialog");
    await dialog.getByTestId("task-start").click();
    await expect(dialog.getByText("Fill this in.")).toHaveCount(2);
    await dialog.getByTestId("task-field-email").fill("ana");
    await dialog.getByRole("combobox", { name: "Role" }).click();
    await page.getByRole("option", { name: "Member" }).click();
    await dialog.getByTestId("task-start").click();
    await expect(dialog.getByText("Write a valid email.")).toBeVisible();
    await expectNoViolations(page, "the window of a task");
    await dialog.getByTestId("task-field-email").fill("ana@example.com");
    await dialog.getByTestId("task-start").click();
    const card = page.getByTestId("chat-run");
    await expect(card).toContainText("It needs your approval");
    await expect(page.getByTestId("chat-task")).toContainText("ana@example.com");
    expect((await aiMock(request, {})).invited).toEqual([]);
    await page.getByTestId("ai-run-approve").click();
    await expect(page.getByTestId("chat-answer")).toContainText("I invited ana@example.com.");
    expect((await aiMock(request, {})).invited).toEqual(["ana@example.com"]);
  });

  test("the owner writes one for the company, uses it, changes it and deletes it", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/ai/agents");
    await page.getByRole("link", { name: "Tasks", exact: true }).click();
    await expect(page).toHaveURL(/\/ai\/tasks$/);
    await expect(page.getByText("Save what you ask often")).toBeVisible();
    await expectNoViolations(page, "tasks");

    await page.getByTestId("task-new").click();
    await page.getByTestId("task-title").fill("Follow up a quote");
    await page.getByTestId("task-description").fill("For a customer that did not answer");
    await page.getByTestId("task-text").fill("Write a short note to [customer] about [topic].");
    await expect(page.getByTestId("task-blanks")).toContainText("customer");
    await page.getByRole("radio", { name: "Only some roles" }).click();
    await page.getByRole("checkbox", { name: "Support" }).check();
    await expectNoViolations(page, "the editor of a task");
    await page.getByTestId("task-save").click();
    const company = page.getByTestId("task-group-company");
    await expect(company).toContainText("Follow up a quote");
    await expect(company).toContainText("Seen by: Support");

    // "Use" opens the chat with its window: nothing ran from the link
    await page.getByRole("link", { name: "Use Follow up a quote" }).click();
    await expect(page).toHaveURL(/\/ai\/chat\?task=1$/);
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Follow up a quote");
    await expect(page.getByTestId("chat-question")).toHaveCount(0);
    await dialog.getByTestId("task-field-customer").fill("Luis");
    await dialog.getByTestId("task-field-topic").fill("bread");
    await dialog.getByTestId("task-start").click();
    await expect(page.getByTestId("chat-answer")).toBeVisible();
    await expect(page.getByTestId("chat-task")).toContainText("Luis");

    await open(page, "/ai/tasks");
    await page.getByRole("button", { name: "Edit Follow up a quote" }).click();
    await page.getByRole("radio", { name: "Everybody in the company" }).click();
    await page.getByTestId("task-title").fill("Follow up");
    await page.getByTestId("task-save").click();
    await expect(company).toContainText("Everybody sees it");
    await page.getByRole("button", { name: "Delete Follow up" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(company).toHaveCount(0);
  });

  test("a question of the chat is saved as a task and is the first card", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("chat-input").fill("How are returns handled?");
    await page.getByTestId("chat-input").press("Enter");
    await expect(page.getByTestId("chat-answer")).toContainText("7 days");
    await page.getByTestId("chat-question").hover();
    await page.getByTestId("chat-save-task").click();
    await expect(page.getByTestId("task-text")).toHaveValue("How are returns handled?");
    await page.getByTestId("task-title").fill("Returns");
    await page.getByTestId("task-save").click();
    await expect(page.getByTestId("task-editor")).toHaveCount(0);
    // The conversation is still there after saving
    await expect(page.getByTestId("chat-answer")).toContainText("7 days");
    await open(page, "/ai/chat");
    await expect(page.getByTestId("chat-tasks").getByRole("button").first()).toContainText(
      "Returns",
    );
  });

  test("off in the app or in the plan", async ({ page, request }) => {
    await aiMock(request, { tasks: "not_in_plan" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/tasks");
    await expect(page.getByText("Tasks are not in your plan")).toBeVisible();
    await aiMock(request, { tasks: "off" });
    await open(page, "/ai/agents");
    await expect(page.getByRole("link", { name: "Tasks", exact: true })).toHaveCount(0);
    await open(page, "/ai/chat");
    await expect(page.getByTestId("chat-tasks")).toHaveCount(0);
  });

  test("at 390 px and in the five languages nothing is cut nor missing", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.owner);
    for (const code of LANGUAGES) {
      await speak(page, code);
      for (const path of ["/ai/tasks", "/ai/chat"]) {
        await open(page, path);
        expect(await overflow(page), `${code} ${path}`).toBeLessThanOrEqual(0);
        await expect(page.locator("body")).not.toContainText("ai.tasks.");
      }
      await open(page, "/ai/tasks");
      await page.getByTestId("task-new").click();
      await expect(page.getByTestId("task-editor")).toBeVisible();
      expect(await overflow(page), `${code} editor`).toBeLessThanOrEqual(0);
      await expect(page.getByTestId("task-editor")).not.toContainText("ai.tasks.");
      // The window covers the menu of the languages: closed before the next one
      await page.keyboard.press("Escape");
      await expect(page.getByTestId("task-editor")).toHaveCount(0);
    }
  });

  test("with the keyboard alone: the card, its window and Start", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("task-card-write-email").focus();
    await page.keyboard.press("Enter");
    await expect(page.getByTestId("task-dialog")).toBeVisible();
    await page.getByTestId("task-field-recipient").focus();
    await page.keyboard.type("Luis");
    // The (i) of the next field comes first, then the field
    await page.keyboard.press("Tab");
    await expect(page.getByRole("button", { name: /^More about What is it about/ })).toBeFocused();
    await page.keyboard.press("Tab");
    await page.keyboard.type("the price");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("task-dialog")).toHaveCount(0);
    await expect(page.getByTestId("task-card-write-email")).toBeFocused();
  });
});
