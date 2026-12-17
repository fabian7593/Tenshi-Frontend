import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** What the mock does next with the AI: `on` turns the module on; `web` says whether the platform searches the web. */
const aiMock = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__ai`, { data });

const ask = async (page: Page, text: string) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("what the AI may use (4c)", () => {
  test("the owner keeps the general knowledge off, and the chat shows the lock and answers only from the files", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    const card = page.getByTestId("ai-knowledge");
    await expect(card).toContainText("What the AI may use");
    await expect(page.getByTestId("ai-knowledge-web-cost")).toHaveText("1 credit per search.");
    await expectNoViolations(page, "company what the AI may use");
    await page.getByTestId("ai-knowledge-general").getByRole("radio", { name: "Off" }).click();
    await page.getByTestId("ai-knowledge-save").click();
    await expect(card.getByText("Saved.")).toBeVisible();

    await open(page, "/ai/chat");
    const uses = page.getByTestId("chat-knowledge");
    await expect(uses).toHaveText("Uses: Only the files");
    await uses.click();
    await expect(page.getByRole("switch", { name: "General knowledge" })).toBeDisabled();
    await expect(page.getByTestId("chat-knowledge-general")).toContainText("Set by your company");
    // The last kind on stays on
    await expect(page.getByRole("switch", { name: "Our files" })).toBeDisabled();
    await expectNoViolations(page, "chat what it uses");

    await ask(page, "Is there nothing about the weather?");
    const note = page.getByTestId("chat-no-sources");
    await expect(note).toContainText("Nothing was charged. Add the file that has the answer.");
    await expect(note.getByRole("button", { name: "Answer with what it knows" })).toHaveCount(0);
  });

  test("the person adds the web: the answer cites a page that opens in a new tab and costs the search", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    const uses = page.getByTestId("chat-knowledge");
    await uses.click();
    await expect(page.getByTestId("chat-knowledge-web")).toContainText(
      "Searches the web and links the pages. 1 credit per search.",
    );
    await page.getByRole("switch", { name: "Web" }).click();
    await expect(uses).toHaveText("Uses: Files first + web");

    await ask(page, "Which returns apply?");
    const answer = page.getByTestId("chat-answer");
    await expect(answer).toContainText("Most shops give 14 days");
    const link = answer.getByTestId("chat-source-web");
    await expect(link).toHaveAttribute("href", "https://example.com/returns");
    await expect(link).toHaveAttribute("target", "_blank");
    await expect(link).toHaveAttribute("rel", "noopener noreferrer");
    await expect(answer.getByTestId("chat-not-in-files")).toHaveCount(0);
    await expect(page.getByTestId("chat-cost")).toHaveText("4 credits");
    await expectNoViolations(page, "chat answer with the web");

    // The citation of the web opens what the search found, with its page
    await answer.getByRole("button", { name: "2: Return rules for shops" }).click();
    const dialog = page.getByTestId("chat-cite-dialog");
    await expect(dialog).toContainText("from the web");
    await expect(dialog.getByTestId("chat-cite-open-web")).toHaveAttribute(
      "href",
      "https://example.com/returns",
    );
    await page.keyboard.press("Escape");

    await page.reload();
    await expect(page.getByTestId("chat-knowledge")).toHaveText("Uses: Files first + web");
  });

  test("a failed search of the web says so, and keeps the question", async ({ page, request }) => {
    await aiMock(request, { on: true, web: "fail" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("chat-knowledge").click();
    await page.getByRole("switch", { name: "Web" }).click();
    await ask(page, "Prices of flour today?");
    await expect(
      page.getByText("The search of the web did not answer. Ask again, or turn the web off."),
    ).toBeVisible();
    await expect(page.getByTestId("chat-input")).toHaveValue("Prices of flour today?");
  });

  test("without a search of the web on the platform, the web is not offered and the company sees why", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, web: "off" });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    await expect(page.getByTestId("ai-knowledge-web-unavailable")).toHaveText(
      "The platform has no search of the web turned on.",
    );
    await expect(
      page.getByTestId("ai-knowledge-web").getByRole("radio", { name: "On", exact: true }),
    ).toBeDisabled();
    await open(page, "/ai/chat");
    await page.getByTestId("chat-knowledge").click();
    await expect(page.getByRole("switch", { name: "Web" })).toHaveCount(0);
  });
});
