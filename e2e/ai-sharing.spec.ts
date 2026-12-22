import {
  expect,
  test,
  type APIRequestContext,
  type Browser,
  type Locator,
  type Page,
} from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, mockCalls, open, overflow, resetMock, signIn, useTheme } from "./helpers";

const MANAGER = "mara.manager@example.com";
const MEMBER = "mia.member@example.com";

/** `share`: `on`, `off` or `not_in_plan`; `team`: every member of the company uses the AI. */
const aiMock = (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}/__ai`, { data: { on: true, team: true, ...data } });

/** Asks something in a new chat of Olga and answers the address of the conversation. */
async function conversation(page: Page, text = "Which returns apply?"): Promise<string> {
  await signIn(page, USERS.owner);
  await open(page, "/ai/chat");
  await ask(page, text);
  await expect(page.getByTestId("chat-answer")).toHaveCount(1);
  await expect(page).toHaveURL(/\/ai\/chat\/[A-Za-z0-9-]+$/);
  return new URL(page.url()).pathname;
}
const ask = async (page: Page, text: string) => {
  await page.getByTestId("chat-input").fill(text);
  await page.getByTestId("chat-input").press("Enter");
};
const shareDialog = async (page: Page): Promise<Locator> => {
  await expect(page.getByTestId("chat-share")).toBeEnabled();
  await page.getByTestId("chat-share").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("radio", { name: /Only me/ })).toBeVisible();
  return dialog;
};
/** Marks who reads it and waits until it is saved (then the link may be copied). */
const shareWithCompany = async (page: Page) => {
  const dialog = await shareDialog(page);
  await dialog.getByText("The whole company (Acme Inc.)").click();
  await expect(dialog.getByTestId("share-copy")).toBeEnabled();
  await dialog.getByTestId("share-done").click();
};
const asAnother = async (browser: Browser, email: string) => {
  const context = await browser.newContext();
  const page = await context.newPage();
  await signIn(page, email);
  return { page, close: () => context.close() };
};
const sharedList = (page: Page) => page.getByTestId("chat-shared-list").locator("visible=true");

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("sharing a conversation of the AI (/ai/chat)", () => {
  test("with one person: they find it, read it and continue in their own copy; nobody else does", async ({
    page,
    browser,
    request,
  }) => {
    await aiMock(request);
    const address = await conversation(page);
    const dialog = await shareDialog(page);
    await expectNoViolations(page, "share dialog", true);
    await dialog.getByText("Chosen people").click();
    await expect(dialog.getByTestId("share-nobody")).toBeVisible();
    await expect(dialog.getByTestId("share-copy")).toBeDisabled();
    await dialog.getByTestId("share-find").fill("mara");
    // The list changes when the search answers: the box is marked once only she is left, so nothing moves under the click
    await expect(dialog.getByTestId("share-person")).toHaveCount(1);
    await dialog.getByRole("checkbox", { name: /Mara/ }).check();
    await expect(dialog.getByTestId("share-copy")).toBeEnabled();
    await expect(dialog).toContainText("They can read it and continue in their own copy.");
    await expect(dialog).toContainText("They also see what you ask later");
    await expect(dialog).toContainText("They get a notice with a button that opens it.");
    // A search that does not find her keeps her marked in the list
    await dialog.getByTestId("share-find").fill("sol");
    await expect(dialog.getByRole("checkbox", { name: /Sol/ })).toBeVisible();
    await expect(dialog.getByRole("checkbox", { name: /Mara/ })).toBeChecked();
    await expectNoViolations(page, "share dialog with people", true);
    await dialog.getByTestId("share-done").click();
    await expect(page.getByTestId("chat-share")).toHaveText("Shared");

    const mara = await asAnother(browser, MANAGER);
    await open(mara.page, "/ai/chat");
    await expect(sharedList(mara.page)).toContainText("From Olga Owner");
    await sharedList(mara.page).getByTestId("chat-shared-row").click();
    await expect(mara.page).toHaveURL(new RegExp(`${address}$`));
    await expect(mara.page.getByTestId("chat-shared-by")).toHaveText("Shared by Olga Owner");
    await expect(mara.page.getByTestId("chat-answer")).toContainText("Fresh bread has no returns.");
    for (const id of ["chat-input", "chat-useful", "chat-again", "chat-share", "chat-cost"])
      await expect(mara.page.getByTestId(id)).toHaveCount(0);
    await expectNoViolations(mara.page, "conversation shared with me");

    // Olga asks again in hers: who reads it sees it too
    await ask(page, "And the sealed products?");
    await expect(page.getByTestId("chat-answer")).toHaveCount(2);
    await mara.page.reload();
    await expect(mara.page.getByTestId("chat-answer")).toHaveCount(2);

    await mara.page.getByTestId("chat-copy-mine").click();
    await expect(mara.page).not.toHaveURL(new RegExp(`${address}$`));
    await expect(mara.page.getByTestId("chat-input")).toBeVisible();
    await expect(mara.page.getByTestId("chat-answer")).toHaveCount(2);
    await ask(mara.page, "And in my shop?");
    await expect(mara.page.getByTestId("chat-answer")).toHaveCount(3);
    await page.reload();
    await expect(page.getByTestId("chat-answer")).toHaveCount(2);
    await mara.close();

    const mia = await asAnother(browser, MEMBER);
    await open(mia.page, address);
    await expect(mia.page.getByTestId("chat-cannot-open")).toContainText(
      "You can't open this conversation",
    );
    await expectNoViolations(mia.page, "conversation that cannot be opened");
    await mia.page.getByRole("link", { name: "Go to my chat" }).click();
    await expect(mia.page.getByTestId("chat")).toBeVisible();
    await expect(mia.page.getByTestId("chat-shared-list")).toHaveCount(0);
    await mia.close();
  });

  test("with the whole company, and then with nobody: the link says it kindly", async ({
    page,
    browser,
    request,
  }) => {
    await aiMock(request);
    const address = await conversation(page);
    await shareWithCompany(page);
    const id = address.split("/").at(-1) ?? "";
    const link = `/open?company=org-1&to=${encodeURIComponent(address)}`;

    const mia = await asAnother(browser, MEMBER);
    await mia.page.goto(link);
    await expect(mia.page.getByTestId("chat-shared-by")).toHaveText("Shared by Olga Owner");
    // Mia, an ordinary member without the list of the team, chooses people for hers, by their names
    await mia.page.getByTestId("chat-copy-mine").click();
    await expect(mia.page).not.toHaveURL(new RegExp(`${address}$`));
    const hers = await shareDialog(mia.page);
    await hers.getByText("Chosen people").click();
    await hers.getByTestId("share-find").fill("sol");
    await expect(hers.getByTestId("share-person")).toHaveCount(1);
    await hers.getByRole("checkbox", { name: /Sol/ }).check();
    await expect(hers.getByTestId("share-copy")).toBeEnabled();
    await expect(hers).not.toContainText("@");
    await hers.getByTestId("share-done").click();
    await expect(mia.page.getByTestId("chat-share")).toHaveText("Shared");

    const dialog = await shareDialog(page);
    await dialog.getByText("Only me").click();
    await expect(dialog.getByTestId("share-copy")).toBeDisabled();
    await dialog.getByTestId("share-done").click();
    await expect(page.getByTestId("chat-share")).toHaveText("Share");

    // What is open keeps its text, and its copy says what happened; the link, the same
    await mia.page.goto(link);
    await expect(mia.page.getByTestId("chat-cannot-open")).toBeVisible();
    await mia.close();
    const saved = (await mockCalls(request)).filter(
      (call) => call.method === "PUT" && call.path === `/ai/conversations/${id}/share`,
    );
    expect(saved).toHaveLength(2);
  });

  test("the passage of an attached file never reaches who reads it, nor their copy", async ({
    page,
    browser,
    request,
  }) => {
    await aiMock(request);
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    await page.getByTestId("chat-attach-input").setInputFiles({
      name: "Supplier contract.md",
      mimeType: "text/markdown",
      buffer: Buffer.from("Late deliveries pay a penalty of 2% per day."),
    });
    await expect(page.getByTestId("chat-attachment")).toContainText("Supplier contract.md");
    await ask(page, "What does the attached file say?");
    await expect(page.getByTestId("chat-answer")).toContainText("Fresh bread has no returns.");
    await page.reload();
    await page.getByTestId("chat-source").click();
    await expect(page.getByTestId("chat-cite-dialog")).toContainText("PRIVATE passage");
    await page.keyboard.press("Escape");
    await shareWithCompany(page);

    const mara = await asAnother(browser, MANAGER);
    await open(mara.page, new URL(page.url()).pathname);
    const hidden = async () => {
      expect(await mara.page.content()).not.toContain("PRIVATE passage");
      await mara.page.getByTestId("chat-source").click();
      await expect(mara.page.getByTestId("chat-cite-no-passage")).toContainText(
        "this file can only be opened by the person who attached it",
      );
      await mara.page.keyboard.press("Escape");
      await expect(mara.page.getByTestId("chat-cite-dialog")).toHaveCount(0);
    };
    await hidden();
    await mara.page.getByTestId("chat-copy-mine").click();
    await expect(mara.page.getByTestId("chat-input")).toBeVisible();
    await mara.page.reload();
    await hidden();
    await mara.close();
  });

  test("off there is no button, no list and no page; without it in the plan the button explains it", async ({
    page,
    browser,
    request,
  }) => {
    await aiMock(request, { share: "off" });
    const address = await conversation(page);
    await expect(page.getByTestId("chat-share")).toHaveCount(0);
    const mara = await asAnother(browser, MANAGER);
    const response = await mara.page.goto(address);
    expect(response?.status()).toBe(404);
    await mara.close();

    await aiMock(request, { share: "not_in_plan" });
    await page.reload();
    await page.getByTestId("chat-share").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Your plan does not include sharing.");
    await expect(dialog.getByRole("radio")).toHaveCount(0);
    await expect(dialog.getByTestId("share-stop")).toHaveCount(0);
    await expectNoViolations(page, "sharing not in the plan", true);
  });

  test("what was shared before is stopped also when the plan does not include it now", async ({
    page,
    browser,
    request,
  }) => {
    await aiMock(request);
    const address = await conversation(page);
    await shareWithCompany(page);
    await aiMock(request, { share: "not_in_plan", nameless: true });
    const mara = await asAnother(browser, MANAGER);
    await open(mara.page, address);
    // The name of who shares it may not be said
    await expect(mara.page.getByTestId("chat-shared-by")).toHaveText("Shared by somebody");
    await expect(mara.page.getByTestId("chat-copy-mine")).toHaveCount(0);

    await page.reload();
    await page.getByTestId("chat-share").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByTestId("share-still")).toContainText("is still shared");
    await expectNoViolations(page, "still shared without the plan", true);
    await dialog.getByTestId("share-stop").click();
    await expect(dialog).toContainText("Only you can read it now.");
    await page.keyboard.press("Escape");
    await expect(page.getByTestId("chat-share")).toHaveText("Share");
    await mara.page.goto(address);
    await expect(mara.page.getByTestId("chat-cannot-open")).toBeVisible();
    await mara.close();
  });

  for (const theme of THEMES)
    test(`phone (${theme}): the dialog, the list and the copy fit at 390`, async ({
      page,
      browser,
      request,
    }) => {
      await aiMock(request);
      await page.setViewportSize({ width: 390, height: 844 });
      await useTheme(page, theme);
      const address = await conversation(page);
      await expect(page.getByTestId("chat-title")).toBeVisible();
      const dialog = await shareDialog(page);
      await dialog.getByText("Chosen people").click();
      await dialog.getByRole("checkbox", { name: /Mara/ }).check();
      await expect(dialog.getByTestId("share-copy")).toBeEnabled();
      const box = await dialog.boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(390);
      expect((await dialog.getByTestId("share-copy").boundingBox())?.height).toBeGreaterThanOrEqual(
        40,
      );
      expect(await overflow(page)).toBeLessThanOrEqual(0);
      await expectNoViolations(page, `share dialog on a phone, ${theme}`, true);
      await dialog.getByTestId("share-done").click();

      const mara = await asAnother(browser, MANAGER);
      await mara.page.setViewportSize({ width: 390, height: 844 });
      await useTheme(mara.page, theme);
      await open(mara.page, "/ai/chat");
      await mara.page.getByTestId("chat-open-list").click();
      await sharedList(mara.page).getByTestId("chat-shared-row").click();
      await expect(mara.page).toHaveURL(new RegExp(`${address}$`));
      await expect(mara.page.getByTestId("chat-copy-mine")).toBeInViewport();
      expect(await overflow(mara.page)).toBeLessThanOrEqual(0);
      await expectNoViolations(mara.page, `shared conversation on a phone, ${theme}`);
      await mara.close();
    });
});
