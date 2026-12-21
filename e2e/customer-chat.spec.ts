import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, overflow, resetMock, signIn } from "./helpers";

/**
 * Spec 130 (5.10), the chat for the customers of your customer: a company sets it up on its page, a visitor with no
 * account asks on the page of the chat (or on the website, through the script), leaves an email when the chat does not
 * know, and the company reads and deletes the conversation. `/__customer-chat` of the mock turns the module on.
 */

interface Kept {
  chats: Record<string, { public_key: string | null; origins: string[] }>;
  conversations: { id: string; email: string | null }[];
}
const chatMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__customer-chat`, { data })).json() as Promise<Kept>;

const MEMBER = "mia.member@example.com";
// Websites on this computer: http is allowed there, so the script of the web (http) is not mixed content
const WEBSITE = "http://127.0.0.1:4999";
const PAGE = "/org/customer-chat";

/** The owner turns the chat on for Acme, on [website] and on its own page; answers the public key. */
async function setUp(page: Page, request: APIRequestContext, website = WEBSITE): Promise<string> {
  await signIn(page, USERS.owner);
  await open(page, PAGE);
  const form = page.getByTestId("chat-settings");
  await form.getByRole("switch", { name: "Answer the visitors of my website" }).click();
  await form.getByLabel("First message", { exact: true }).fill("Hi! Ask me about our menu.");
  await form.getByRole("textbox", { name: "Your websites" }).fill(website);
  await form.getByRole("textbox", { name: "Your websites" }).press("Enter");
  await page.getByTestId("chat-save").click();
  await expect(page.getByText("Saved. Your visitors see the changes now.")).toBeVisible();
  const kept = await chatMock(request);
  const key = kept.chats["org:org-1"]?.public_key ?? null;
  expect(key).not.toBeNull();
  return key ?? "";
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the chat for the customers of your customer (spec 130, 5.10)", () => {
  test("with the module off there is no tab and no page", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, PAGE);
    await expect(page.getByTestId("chat-settings")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Chat for your customers" })).toHaveCount(0);
  });

  test("a plan without it says so, with Change plan", async ({ page, request }) => {
    await chatMock(request, { on: true, plan: false });
    await signIn(page, USERS.owner);
    await open(page, PAGE);
    await expect(page.getByTestId("chat-plan")).toBeVisible();
    await expect(page.getByRole("link", { name: "Change plan" })).toBeVisible();
    await expect(page.getByTestId("chat-settings")).toHaveCount(0);
  });

  test("a member of the team without the permission has no access", async ({ page, request }) => {
    await chatMock(request, { on: true });
    await signIn(page, MEMBER);
    await open(page, PAGE);
    await expect(page.getByTestId("chat-settings")).toHaveCount(0);
  });

  test("the owner sets it up: the line for the website, the link and the preview", async ({
    page,
    request,
  }) => {
    await chatMock(request, { on: true });
    const key = await setUp(page, request);
    const install = page.getByTestId("chat-install");
    await expect(install.getByRole("textbox", { name: "Line for your website" })).toHaveValue(
      `<script src="${E2E.webOrigin}/c/widget.js" data-key="${key}" async></script>`,
    );
    await expect(install.getByRole("textbox", { name: "Link to its own page" })).toHaveValue(
      `${E2E.webOrigin}/c/${key}`,
    );
    await expect(page.getByTestId("chat-preview")).toContainText("Hi! Ask me about our menu.");
    await expect(page.getByTestId("chat-usage")).toContainText("On");
    await expectNoViolations(page, "the chat for the customers, set up");
    // A website that is not one is said on its field, before saving
    const websites = page
      .getByTestId("chat-settings")
      .getByRole("textbox", { name: "Your websites" });
    await websites.fill("not a website");
    await websites.press("Enter");
    await expect(page.getByText("“not a website” is not a website.")).toBeVisible();
  });

  test("a new line stops the old one, and asks first", async ({ page, request }) => {
    await chatMock(request, { on: true });
    const key = await setUp(page, request);
    await page.getByText("Technical details").click();
    await page.getByTestId("chat-new-key").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("Make a new line?");
    await dialog.getByRole("button", { name: "Make a new line" }).click();
    await expect(dialog).toHaveCount(0);
    const kept = await chatMock(request);
    expect(kept.chats["org:org-1"]?.public_key).not.toBe(key);
    await open(page, `/c/${key}`);
    await expect(page.getByTestId("chat-closed")).toBeVisible();
  });

  test("a visitor asks on its own page, leaves an email, and the company reads and deletes it", async ({
    page,
    browser,
    request,
  }) => {
    await chatMock(request, { on: true });
    const key = await setUp(page, request);

    // The visitor: another browser, no account
    // A page of its own context: the checks of accessibility need one
    const visitor = await (await browser.newContext()).newPage();
    await open(visitor, `/c/${key}`);
    await expect(visitor.getByTestId("chat-log")).toContainText("Hi! Ask me about our menu.");
    await expectNoViolations(visitor, "the page of the chat of a visitor");
    const box = visitor.getByRole("textbox", { name: "Your message" });
    await box.fill("Do you have gluten-free dishes?");
    await box.press("Enter");
    await expect(visitor.getByTestId("chat-log")).toContainText("the risotto and the grilled fish");
    await box.fill("Can I bring my dog?");
    await visitor.getByRole("button", { name: "Send" }).click();
    await expect(visitor.getByTestId("chat-log")).toContainText("I do not know that one yet.");
    const email = visitor.getByTestId("chat-email");
    await email.getByRole("textbox").fill("visitor@example.com");
    await email.getByRole("button", { name: "Send" }).click();
    await expect(visitor.getByTestId("chat-email-sent")).toBeVisible();
    // The conversation is still there on the next visit
    await visitor.reload();
    await expect(visitor.getByTestId("chat-log")).toContainText("Can I bring my dog?");
    await visitor.context().close();

    // The company
    await open(page, PAGE);
    await page.getByRole("tab", { name: "Conversations" }).click();
    const row = page.getByTestId("chat-conversation");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Do you have gluten-free dishes?");
    await expect(row).toContainText("Left an email");
    await row.getByRole("button", { name: "Read" }).click();
    const sheet = page.getByTestId("chat-conversation-read");
    await expect(sheet).toContainText("visitor@example.com");
    await expect(sheet).toContainText("It did not know");
    await page.keyboard.press("Escape");
    await row.getByRole("button", { name: "Delete" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Delete" }).click();
    await expect(page.getByTestId("chat-conversation")).toHaveCount(0);
    expect((await chatMock(request)).conversations).toEqual([]);
  });

  test("on the website the script opens the chat in a frame, and only there", async ({
    page,
    browser,
    browserName,
    request,
  }) => {
    await chatMock(request, { on: true });
    const key = await setUp(page, request);
    // The websites of the test are made up by the test and the app runs on this computer: Chrome asks before a page
    // reaches this computer, so the permission is given (a real website and a real app are both on the internet)
    const visitor = await (
      await browser.newContext({
        permissions: browserName === "chromium" ? ["local-network-access"] : [],
      })
    ).newPage();
    const website = (address: string) =>
      visitor.route(`${address}/`, (route) =>
        route.fulfill({
          contentType: "text/html",
          body: `<!doctype html><html><body><h1>Shop</h1><script src="${E2E.webOrigin}/c/widget.js" data-key="${key}" async></script></body></html>`,
        }),
      );
    await website(WEBSITE);
    await visitor.goto(`${WEBSITE}/`);
    const frame = visitor.frameLocator("iframe[title='Chat']");
    await frame.getByTestId("chat-launcher").click();
    await expect(frame.getByTestId("chat-panel")).toBeVisible();
    const box = frame.getByRole("textbox", { name: "Your message" });
    await box.fill("Gluten?");
    await box.press("Enter");
    await expect(frame.getByTestId("chat-log")).toContainText("gluten-free");
    // The company sees that its line works there
    await open(page, PAGE);
    const install = page.getByTestId("chat-install");
    await expect(install).toContainText(`It works on ${WEBSITE}.`);
    // Another website: the app names only the websites of the company (frame-ancestors), so the browser refuses the frame
    const other = "http://127.0.0.1:4998";
    await website(other);
    const answered = visitor.waitForResponse((response) =>
      response.url().includes(`/c/${key}?origin=${encodeURIComponent(other)}`),
    );
    await visitor.goto(`${other}/`);
    const policy = (await (await answered).allHeaders())["content-security-policy"] ?? "";
    expect(policy).toContain(`frame-ancestors ${WEBSITE}`);
    expect(policy).not.toContain(other);
    // Firefox puts its own error page in a refused frame, which a test cannot look into: there the header is the proof
    if (browserName !== "firefox") {
      await expect(
        visitor.frameLocator("iframe[title='Chat']").getByTestId("chat-launcher"),
      ).toHaveCount(0);
    }
    // Nothing broken shows to a visitor there, and the company reads which address is missing and adds it
    await expect(visitor.locator("iframe[title='Chat']")).toBeHidden();
    await install.getByRole("button", { name: "Check now" }).click();
    await install.getByRole("button", { name: `Add ${other}` }).click();
    await expect(install).toContainText("Added.");
    await visitor.goto(`${other}/`);
    await expect(
      visitor.frameLocator("iframe[title='Chat']").getByTestId("chat-launcher"),
    ).toBeVisible();
    await visitor.context().close();
  });

  test("on a phone nothing scrolls sideways", async ({ page, request }) => {
    await chatMock(request, { on: true });
    const key = await setUp(page, request);
    await page.setViewportSize({ width: 360, height: 740 });
    await open(page, PAGE);
    expect(await overflow(page)).toBe(0);
    await open(page, `/c/${key}`);
    await expect(page.getByTestId("chat-panel")).toBeVisible();
    expect(await overflow(page)).toBe(0);
  });

  test("without companies each account has its own chat, in its work area", async ({
    page,
    request,
  }) => {
    await chatMock(request, { on: true });
    await signIn(page, USERS.client);
    await open(page, "/customer-chat");
    await expect(page.getByTestId("chat-settings")).toBeVisible();
    await open(page, PAGE);
    await expect(page.getByTestId("chat-settings")).toHaveCount(0);
  });
});
