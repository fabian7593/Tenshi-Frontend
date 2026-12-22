import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { LANGUAGES, USERS, open, overflow, resetMock, signIn, speak } from "./helpers";

/**
 * Step 8 of phase 4 (spec 130, 5.8 d15): "Connect your AI" of each person and of a company, and "AI tools" of the
 * platform. `/__mcp` of the mock turns the module `mcp` on (it is off by default) and answers what it keeps.
 */
interface Kept {
  tokens: {
    id: number;
    name: string;
    status: string;
    organization_id: string | null;
    owner: string;
  }[];
  servers: {
    name: string;
    tools: { name: string; approval: boolean; synced: boolean }[];
    is_active: boolean;
  }[];
  offCompanies: string[];
}
const mcpMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__mcp`, { data })).json() as Promise<Kept>;

const MEMBER = "mia.member@example.com";
const dialog = (page: Page) => page.getByRole("dialog");
/** The window of a new key, before it is made. */
const newKey = (page: Page) => page.getByRole("dialog", { name: "Connect an AI" });
/** The window with the key: it must be closed with its button (an alert dialog). */
const keyReady = (page: Page) => page.getByRole("alertdialog", { name: "Your key is ready" });

/** Signs in as another person in the same test: the session of the one before is dropped first. */
async function signInAs(page: Page, email: string): Promise<void> {
  await page.context().clearCookies();
  await signIn(page, email);
}

/** Makes a key named [name] from the account tab; leaves the window with the key open. */
async function makeKey(page: Page, name: string): Promise<void> {
  await page.getByTestId("mcp-new-key").first().click();
  await newKey(page).getByLabel("Name", { exact: true }).fill(name);
  await page.getByTestId("mcp-key-create").click();
  await expect(keyReady(page)).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("with the module mcp off", () => {
  test("nothing shows: no tab, no menu entry, no page", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account");
    await expect(page.getByRole("link", { name: "Connect your AI" })).toHaveCount(0);
    expect((await page.goto("/account/connect-ai"))?.status()).toBe(404);
    await signInAs(page, USERS.superAdmin);
    await open(page, "/platform");
    await expect(page.getByRole("link", { name: "AI tools" })).toHaveCount(0);
    expect((await page.goto("/platform/ai-tools"))?.status()).toBe(404);
    await signInAs(page, USERS.owner);
    expect((await page.goto("/org/connect-ai"))?.status()).toBe(404);
  });
});

test.describe("Connect your AI, a person (step 8)", () => {
  test.beforeEach(async ({ request }) => {
    await mcpMock(request, { on: true });
  });

  test("an empty page says what it is for; a key is made, shown once with the blocks to paste, and revoked", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/connect-ai");
    await expect(page.getByRole("heading", { name: "Your AI is not connected yet" })).toBeVisible();
    await expect(page.getByText(/For example: ask Claude/)).toBeVisible();
    await expectNoViolations(page, "connect your AI, empty");

    await page.getByTestId("mcp-new-key").click();
    // Without a name it says so; the (i) explains each field
    await newKey(page).getByLabel("Name", { exact: true }).fill("");
    await page.getByTestId("mcp-key-create").click();
    await expect(newKey(page).getByText("Write a name.")).toBeVisible();
    await expect(newKey(page).getByRole("button", { name: "More about Name" })).toBeVisible();
    await expect(
      newKey(page).getByRole("button", { name: "More about Stops working on" }),
    ).toBeVisible();
    await newKey(page).getByLabel("Name", { exact: true }).fill("Claude on my laptop");
    await page.getByTestId("mcp-key-create").click();

    // The key once, the blocks for each assistant, and the window closes only with its button
    await expect(
      keyReady(page).getByText("Copy it now: it is shown only this time.", { exact: false }),
    ).toBeVisible();
    await expect(keyReady(page).getByLabel("Your key", { exact: true })).toHaveValue(
      /^tmcp_mock001/,
    );
    await expect(page.getByTestId("mcp-block-claude")).toContainText('"mcp-remote"');
    await expect(page.getByTestId("mcp-block-claude")).toContainText("https://api.example.com/mcp");
    await keyReady(page).getByRole("tab", { name: "Cursor" }).click();
    await expect(page.getByTestId("mcp-block-cursor")).toContainText(
      '"Authorization": "Bearer tmcp_mock001',
    );
    await keyReady(page).getByRole("tab", { name: "ChatGPT" }).click();
    await expect(keyReady(page).getByText(/does not offer it yet/)).toBeVisible();
    await expectNoViolations(page, "the new key", true);
    await page.keyboard.press("Escape");
    await expect(keyReady(page)).toBeVisible();
    await page.getByTestId("mcp-key-done").click();
    await expectNoViolations(page, "the keys");

    // The list: never the key, when it ends, and where it was last used
    const row = page.getByTestId("mcp-key-1");
    await expect(row).toContainText("Claude on my laptop");
    await expect(row).toContainText("Working");
    await expect(row).toContainText("Not used yet");
    await expect(page.getByText(/tmcp_mock001/)).toHaveCount(0);
    await expect(page.getByTestId("mcp-in-use")).toHaveText("1 of 3 keys in use");
    await mcpMock(request, { used: 1, client: "claude-ai" });
    await open(page, "/account/connect-ai");
    await expect(row).toContainText(/Last used .* in Claude/);

    // Revoking asks first and says what happens
    await row.getByRole("button", { name: "Revoke" }).click();
    await expect(dialog(page)).toContainText("stops at once");
    await dialog(page).getByRole("button", { name: "Revoke" }).click();
    await expect(row).toContainText("Revoked");
    await expect(row.getByRole("button", { name: "Revoke" })).toHaveCount(0);
    const kept = await mcpMock(request);
    expect(kept.tokens.map((token) => [token.name, token.status])).toEqual([
      ["Claude on my laptop", "revoked"],
    ]);
  });

  test("the limit of keys is said in words", async ({ page }) => {
    await signIn(page, USERS.client);
    await open(page, "/account/connect-ai");
    for (const name of ["One", "Two", "Three"]) {
      await makeKey(page, name);
      await page.getByTestId("mcp-key-done").click();
    }
    await expect(page.getByTestId("mcp-in-use")).toHaveText("3 of 3 keys in use");
    await expect(page.getByTestId("mcp-new-key")).toBeDisabled();
    await expect(page.getByText(/You reached the 3 keys you may have/)).toBeVisible();
  });

  test("a company: the keys are of the company of the session, and the owner can stop them all", async ({
    page,
    request,
  }) => {
    await signIn(page, MEMBER);
    await open(page, "/account/connect-ai");
    await expect(page.getByText(/use this app for you in Acme Inc\./)).toBeVisible();
    await makeKey(page, "Cursor at work");
    await page.getByTestId("mcp-key-done").click();
    expect((await mcpMock(request)).tokens[0]?.organization_id).toBe("org-1");
    // A member does not decide for the company
    await open(page, "/org/connect-ai");
    await expect(page.getByRole("switch")).toHaveCount(0);

    await signInAs(page, USERS.owner);
    await open(page, "/org/connect-ai");
    await expect(page.getByTestId("mcp-company-state")).toHaveText(/On:/);
    await expectNoViolations(page, "the switch of the company");
    await page.getByRole("switch", { name: "Let people connect their own AI" }).click();
    await expect(dialog(page)).toContainText("stop working at once");
    await dialog(page).getByRole("button", { name: "Turn off" }).click();
    await expect(page.getByTestId("mcp-company-state")).toHaveText(/Off:/);
    expect((await mcpMock(request)).offCompanies).toEqual(["org-1"]);

    // The member sees why, and cannot make a key there
    await signInAs(page, MEMBER);
    await open(page, "/account/connect-ai");
    await expect(page.getByText(/Acme Inc\. turned this off/)).toBeVisible();
    await expect(page.getByTestId("mcp-new-key")).toHaveCount(0);

    // On again: no question, and it works again
    await signInAs(page, USERS.owner);
    await open(page, "/org/connect-ai");
    await page.getByRole("switch", { name: "Let people connect their own AI" }).click();
    await expect(page.getByTestId("mcp-company-state")).toHaveText(/On:/);
    expect((await mcpMock(request)).offCompanies).toEqual([]);
  });

  test("on a phone, in the five languages, nothing goes out of the page", async ({ page }) => {
    test.setTimeout(120_000);
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, USERS.client);
    await open(page, "/account/connect-ai");
    await makeKey(page, "Phone");
    await page.getByTestId("mcp-key-done").click();
    for (const language of LANGUAGES) {
      await open(page, "/account/connect-ai");
      await speak(page, language);
      await expect(page.getByTestId("mcp-key-1")).toBeVisible();
      expect(await overflow(page), `keys in ${language}`).toBeLessThanOrEqual(0);
    }
  });
});

test.describe("AI tools, the super admin (step 8)", () => {
  test.beforeEach(async ({ request }) => {
    await mcpMock(request, { on: true });
  });

  test("adds a server, chooses its tools (a blocked one cannot be), turns it off and removes it", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/ai-tools");
    await expect(page.getByRole("heading", { name: "No AI tools yet" })).toBeVisible();
    await expectNoViolations(page, "AI tools, empty");

    await page.getByTestId("mcp-add-server").click();
    const sheet = page.getByRole("dialog", { name: "Connect another system" });
    await sheet.getByLabel("Name", { exact: true }).fill("Our Docs");
    await expect(sheet.getByText("Saved as our_docs")).toBeVisible();
    await sheet.getByLabel("Address", { exact: true }).fill("docs.example.com");
    await page.getByTestId("mcp-server-save").click();
    await expect(sheet.getByText("Write a full address that starts with https://")).toBeVisible();
    await sheet.getByLabel("Address", { exact: true }).fill("https://docs.example.com/mcp");
    // How the key is sent is folded: only a system that names a header needs it
    await expect(sheet.getByLabel("With a name of its own")).toBeHidden();
    await sheet.getByText("Advanced options").click();
    await sheet.getByLabel("With a name of its own").check();
    await page.getByTestId("mcp-server-save").click();
    await expect(sheet.getByText("Write the key, or choose the usual way below.")).toBeVisible();
    await sheet.getByLabel("The usual way").check();
    await sheet.getByLabel("Key", { exact: true }).fill("a-key-for-the-test");
    await page.getByTestId("mcp-server-save").click();

    // Right after, the choice of its tools: a new one asks a person first, a blocked one cannot be chosen
    const tools = page.getByRole("dialog", { name: "Tools of our_docs" });
    await expect(tools).toBeVisible();
    await tools.getByTestId("mcp-tool-search").getByRole("checkbox").check();
    await tools.getByRole("switch", { name: "Ask a person before each call of search" }).click();
    await tools.getByTestId("mcp-tool-create_page").getByRole("checkbox").check();
    await expect(tools.getByTestId("mcp-tool-sneaky").getByRole("checkbox")).toBeDisabled();
    await expect(tools.getByTestId("mcp-tool-sneaky")).toContainText(
      "does not pass the safety checks",
    );
    await expectNoViolations(page, "the choice of the tools");
    await page.getByTestId("mcp-tools-save").click();

    const card = page.getByTestId("mcp-server-our_docs");
    await expect(card.getByTestId("mcp-server-count")).toHaveText(
      "2 tools reach the agents of 2 offered",
    );
    expect((await mcpMock(request)).servers[0]?.tools).toEqual([
      { name: "search", approval: false, synced: true, description: "Searches the documents" },
      { name: "create_page", approval: true, synced: true, description: "Writes a new page" },
    ]);
    // Nothing technical on screen until it is unfolded
    await expect(card.getByText("https://docs.example.com/mcp")).toBeHidden();
    await card.getByRole("button", { name: "Technical details" }).click();
    await expect(card.getByText("https://docs.example.com/mcp")).toBeVisible();

    await card.getByRole("switch", { name: "The agents may use our_docs" }).click();
    await expect(card).toContainText("Off");
    await card.getByRole("button", { name: "Remove" }).click();
    await expect(dialog(page)).toContainText("stop using its tools at once");
    await dialog(page).getByRole("button", { name: "Remove" }).click();
    await expect(page.getByRole("heading", { name: "No AI tools yet" })).toBeVisible();
  });

  test("a server that does not answer is said in words", async ({ page, request }) => {
    await mcpMock(request, { serverDown: true });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/ai-tools");
    await page.getByTestId("mcp-add-server").click();
    const sheet = page.getByRole("dialog", { name: "Connect another system" });
    await sheet.getByLabel("Name", { exact: true }).fill("tickets");
    await sheet.getByLabel("Address", { exact: true }).fill("https://tickets.example.com/mcp");
    await page.getByTestId("mcp-server-save").click();
    await expect(
      // The toast, not the words the screen reader is told (they start with «Notifications»)
      page.getByText("Saved, but the system did not answer. Check its address and its key.", {
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByTestId("mcp-server-tickets")).toContainText(
      "Its tools were not checked yet.",
    );
  });

  test("a person of a company never sees them", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/platform/ai-tools");
    await expect(page.getByTestId("mcp-add-server")).toHaveCount(0);
  });
});
