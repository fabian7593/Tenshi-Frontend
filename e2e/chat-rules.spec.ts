import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** What the mock does next with the AI: `on` turns the module on. */
const aiMock = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__ai`, { data });

const ask = async (page: Page, text: string) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the rules of the AI (4d)", () => {
  test("the owner names a competitor: the chat answers the message out of bounds, and the question shows in the list", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    const card = page.getByTestId("ai-rules");
    await expect(card).toContainText("Rules of the AI");
    await expect(page.getByTestId("ai-rules-defaults")).toBeVisible();
    await expect(page.getByTestId("ai-stopped-empty")).toBeVisible();
    await expectNoViolations(page, "company rules of the AI");

    await page.getByTestId("ai-rules-business").fill("A bakery: bread, cakes and orders.");
    const competitors = card.getByRole("textbox", { name: "Competitors" });
    await competitors.fill("Acme Bread");
    await competitors.press("Enter");
    await page.getByTestId("ai-rules-topic-add").click();
    await card.getByRole("textbox", { name: "Topic" }).fill("Politics");
    await card.getByRole("textbox", { name: "Example question" }).fill("Who should I vote for?");
    await page.getByTestId("ai-rules-message").fill("I only help with the bakery.");
    await page.getByTestId("ai-rules-save").click();
    await expect(card.getByText("Saved.")).toBeVisible();
    await expect(page.getByTestId("ai-rules-defaults")).toHaveCount(0);

    await open(page, "/ai/chat");
    await ask(page, "Is acme bread cheaper?");
    const answer = page.getByTestId("chat-answer");
    await expect(answer).toContainText("I only help with the bakery.");
    await expect(answer.getByTestId("chat-out-of-bounds")).toHaveText(
      "Outside the rules of the company: this question was not saved.",
    );
    await expect(page.getByTestId("chat-cost")).toHaveText("1 credit");
    // Nothing was stored: the address is still the one of a new conversation
    await expect(page).toHaveURL(/\/ai\/chat$/);
    await expectNoViolations(page, "chat out of bounds");

    await open(page, "/org/ai");
    await expect(page.getByTestId("ai-stopped-count-competitor")).toHaveText("Competitor: 1");
    const list = page.getByTestId("ai-stopped-list");
    await expect(list).toContainText("«Acme Bread»");
    await expect(list).toContainText("before the model");
    await expect(list).not.toContainText("cheaper");
  });
});
