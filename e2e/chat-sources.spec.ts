import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** Turns the AI of the mock on (with the module rag: the sources and the attachments). */
const aiOn = (request: APIRequestContext) =>
  request.post(`${E2E.mockUrl}/__ai`, { data: { on: true } });

const ask = async (page: Page, text: string) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the sources in the chat (/ai/chat)", () => {
  test("the files come first, a citation opens its passage, and with only the files nothing found offers the general knowledge", async ({
    page,
    request,
  }) => {
    await aiOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    const uses = page.getByTestId("chat-knowledge");
    await expect(uses).toHaveText("Uses: Files first");

    await ask(page, "Which returns apply?");
    const answer = page.getByTestId("chat-answer");
    await expect(answer).toContainText("Fresh bread has no returns.");
    await answer.getByRole("button", { name: "1: Returns policy" }).click();
    const passage = page.getByTestId("chat-cite-dialog");
    await expect(passage).toContainText("Sealed products may be returned within 7 days");
    await expectNoViolations(page, "chat passage", true);
    await page.keyboard.press("Escape");
    await expect(passage).toHaveCount(0);

    // Only the files: nothing in them is no answer, nothing charged, and the way out
    await uses.click();
    await page.getByRole("switch", { name: "General knowledge" }).click();
    await expect(uses).toHaveText("Uses: Only the files");
    await ask(page, "Is there nothing about the weather?");
    const note = page.getByTestId("chat-no-sources");
    await expect(note).toContainText("Nothing about this in the sources");
    await expect(page.getByTestId("chat-answer")).toHaveCount(1);
    await expectNoViolations(page, "chat nothing found");
    await note.getByRole("button", { name: "Answer with what it knows" }).click();
    await expect(page.getByTestId("chat-answer")).toHaveCount(2);
    await expect(page.getByTestId("chat-no-sources")).toHaveCount(0);
    await expect(page.getByTestId("chat-not-in-files")).toHaveText(
      "Not in your files: the AI answered with what it knows.",
    );

    // The choice is kept on this device
    await page.reload();
    await expect(page.getByTestId("chat-knowledge")).toHaveText("Uses: Only the files");
  });

  test("a file attached starts a conversation, becomes ready, and can be saved in the sources", async ({
    page,
    request,
  }) => {
    await aiOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("chat-attach-input").setInputFiles({
      name: "Supplier contract.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("Late deliveries pay a penalty of 2% per day."),
    });
    const chip = page.getByTestId("chat-attachment");
    await expect(chip).toContainText("Supplier contract.md");
    await expect(page).toHaveURL(/\/ai\/chat\/(conv-\d+|[0-9a-f-]{36})$/);
    // Read once while it is being prepared, then ready by itself
    await expect(chip.getByTestId("chat-attachment-save")).toBeVisible({ timeout: 15_000 });
    await chip.getByTestId("chat-attachment-save").click();
    await expect(
      page.getByText("Supplier contract.md is now in the sources.").first(),
    ).toBeVisible();
    await expect(page.getByTestId("chat-attachment")).toHaveCount(0);
  });

  test("a PDF is read before it is attached, and removing it asks nothing more", async ({
    page,
    request,
  }) => {
    await aiOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("chat-attach-input").setInputFiles({
      name: "Price list.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4 prices"),
    });
    const chip = page.getByTestId("chat-attachment");
    await expect(chip).toContainText("Price list.pdf", { timeout: 15_000 });
    await chip.getByRole("button", { name: "Remove Price list.pdf" }).click();
    await expect(page.getByTestId("chat-attachment")).toHaveCount(0);
  });

  test("a program renamed as a PDF is refused in words before it goes up", async ({
    page,
    request,
  }) => {
    await aiOn(request);
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("chat-attach-input").setInputFiles({
      name: "programa.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("MZ\u0090\u0000 a program"),
    });
    await expect(
      page.getByText("It is not really a PDF or a Word file, even if its name says so.").first(),
    ).toBeVisible();
    await expect(page.getByTestId("chat-attachment")).toHaveCount(0);
  });
});
