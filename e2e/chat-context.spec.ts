import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** Turns the AI of the mock on; [context] makes each message weigh 150 tokens, 900, or every question too big. */
const aiOn = (request: APIRequestContext, context: "small" | "big" | "full") =>
  request.post(`${E2E.mockUrl}/__ai`, { data: { on: true, context } });

const ask = async (page: Page, text: string, answers: number) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
  await expect(page.getByTestId("chat-answer")).toHaveCount(answers);
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the context of a conversation (/ai/chat)", () => {
  test("the meter fills, the note warns near the limit and «Summarize and go on» leaves the line of the summary", async ({
    page,
    request,
  }) => {
    await aiOn(request, "big");
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    // From a new chat on: the instructions already take a little
    const meter = page.getByTestId("chat-context-meter");
    await expect(meter).toHaveText(/^Space used \d%$/);
    await ask(page, "Which returns apply?", 1);
    await expect(meter).toHaveText("Space used 27%");
    await ask(page, "And for bread?", 2);
    await ask(page, "And for cakes?", 3);
    await expect(meter).toHaveText("Space used 77%");
    await expect(page.getByTestId("chat-context-note")).toContainText(
      "This conversation is almost full.",
    );

    await meter.click();
    const dialog = page.getByRole("dialog", { name: "The space of this conversation" });
    await expect(dialog).toContainText("This one uses 77% of the space.");
    await expect(dialog).toContainText("About 2 credits");
    // The tokens are for who wants them: folded under the technical details
    await expect(dialog.getByText("It reads 5,520 of the 7,168 tokens that fit.")).toBeHidden();
    await dialog.getByRole("button", { name: "Technical details" }).click();
    await expect(dialog.getByText("It reads 5,520 of the 7,168 tokens that fit.")).toBeVisible();
    await expectNoViolations(page, "chat context", true);
    await dialog.getByRole("button", { name: "Summarize and go on" }).click();
    await expect(dialog).toHaveCount(0);

    const line = page.getByTestId("chat-summary");
    await expect(line).toContainText("The AI summarized the earlier part · 2 credits");
    await expect(meter).toHaveText("Space used 55%");
    await expect(page.getByTestId("chat-context-note")).toHaveCount(0);
    // Every message is still on the screen: the summary is only what the model reads
    await expect(page.getByTestId("chat-answer")).toHaveCount(3);
    await line.getByText("See the summary").click();
    await expect(line).toContainText("The person asked about the returns of sealed products");
    await expectNoViolations(page, "chat summary line");
  });

  test("near the limit the next question summarizes first, and a question too big says it is full", async ({
    page,
    request,
  }) => {
    await aiOn(request, "big");
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await ask(page, "Which returns apply?", 1);
    await ask(page, "And for bread?", 2);
    await ask(page, "And for cakes?", 3);
    await expect(page.getByTestId("chat-summary")).toHaveCount(0);
    await ask(page, "And for cookies?", 4);
    await expect(page.getByTestId("chat-summary")).toContainText(
      "The AI summarized the earlier part · 2 credits",
    );

    await request.post(`${E2E.mockUrl}/__ai`, { data: { context: "full" } });
    await page.getByTestId("chat-input").fill("One more?");
    await page.getByTestId("chat-input").press("Enter");
    await expect(page.getByTestId("chat-context-note")).toContainText(
      "This conversation is full: summarize it to go on, or start a new one.",
    );
    // Nothing reached the model: the question goes back to the box
    await expect(page.getByTestId("chat-input")).toHaveValue("One more?");
    await expect(page.getByTestId("chat-answer")).toHaveCount(4);
  });
});
