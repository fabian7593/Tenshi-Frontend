import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** What the mock does next with the AI: `on` turns the module on, `agents` says whether the plan has them. */
const aiMock = async (request: APIRequestContext, data: Record<string, unknown>) =>
  (await request.post(`${E2E.mockUrl}/__ai`, { data })).json() as Promise<{ invited: string[] }>;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the agents (step 5)", () => {
  test("a plan without agents says so, and the menu still leads there", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/ai/agents");
    await expect(page.getByText("Agents are not in your plan")).toBeVisible();
    await expect(page.getByTestId("ai-agents")).toHaveCount(0);
    // The runs say the same, not "we could not load this page"
    await open(page, "/ai/runs");
    await expect(page.getByText("Agents are not in your plan")).toBeVisible();
  });

  test("the owner asks to invite someone: the run waits for the approval, shows exactly what it will do, and invites on Approve", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, agents: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/agents");
    const cards = page.getByTestId("ai-agents");
    await expect(cards.getByTestId("ai-agent-app-task")).toContainText("Do a task in the app");
    await expect(cards.getByTestId("ai-agent-app-task")).toContainText("Asks for approval");
    await expect(cards.getByTestId("ai-agent-meeting-summary")).toContainText("About 5 credits");
    await expectNoViolations(page, "agents");

    await page.getByRole("link", { name: "Use Do a task in the app" }).click();
    await expect(page.getByTestId("ai-agent-form")).toBeVisible();
    await expect(page.getByTestId("ai-agent-cap")).toHaveValue("50");
    // Empty: the form says so before calling
    await page.getByTestId("ai-agent-start").click();
    await expect(page.getByText("Fill this in.")).toBeVisible();
    await expectNoViolations(page, "agent form");

    // It may look in the files and, if the person turns it on, the web
    const uses = page.getByTestId("ai-agent-uses");
    await expect(uses.getByRole("switch", { name: "Our files" })).toBeChecked();
    await expect(uses.getByRole("switch", { name: "Web" })).not.toBeChecked();
    await uses.getByRole("switch", { name: "Web" }).click();
    await page.getByTestId("ai-agent-field-task").fill("Invite ana@example.com as a member");
    await page.getByTestId("ai-agent-start").click();
    await expect(page).toHaveURL(/\/ai\/runs\/run-1$/);
    await expect(page.getByTestId("ai-run-uses")).toHaveText(
      "May look in: Our files, General knowledge, and Web",
    );
    const decision = page.getByTestId("ai-run-decision");
    await expect(decision).toContainText("It needs your approval");
    const call = page.getByTestId("ai-run-call");
    await expect(call).toContainText("Invite a member");
    await expect(call).toContainText("ana@example.com");
    // What it will do, in words: a person does not know what a route of the API is
    await expect(call).not.toContainText("organization_invitation");
    await expect(page.getByTestId("ai-run-steps")).toContainText(
      "Used: List the members, Search our files, Search the web",
    );
    await expect(page.getByTestId("ai-run-state")).toHaveText("Waits for your approval");
    await expectNoViolations(page, "run waiting for approval");

    await page.getByTestId("ai-run-approve").click();
    await expect(page.getByTestId("ai-run-output")).toHaveText("I invited ana@example.com.");
    await expect(page.getByTestId("ai-run-state")).toHaveText("Done");
    await expect(page.getByTestId("ai-run-decision")).toHaveCount(0);
    expect((await aiMock(request, {})).invited).toEqual(["ana@example.com"]);

    await open(page, "/ai/runs");
    const row = page.getByTestId("ai-run-run-1");
    await expect(row).toContainText("Do a task in the app");
    await expect(row).toContainText("Done");
    await expectNoViolations(page, "runs");
  });

  test("rejecting the approval finishes the run without doing it", async ({ page, request }) => {
    await aiMock(request, { on: true, agents: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/agents/app-task");
    await page.getByTestId("ai-agent-field-task").fill("Invite bo@example.com");
    await page.getByTestId("ai-agent-start").click();
    await page.getByTestId("ai-run-reject").click();
    await expect(page.getByTestId("ai-run-output")).toHaveText("I did not invite bo@example.com.");
    // The step that waited says the call was not done, never that it was used
    await expect(page.getByTestId("ai-run")).toContainText("You did not approve: Invite a member");
    expect((await aiMock(request, {})).invited).toEqual([]);
  });

  test("an approval takes a change, and the same work is not started twice", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, agents: "on" });
    await signIn(page, USERS.owner);
    const start = async () => {
      await open(page, "/ai/agents/app-task");
      await page.getByTestId("ai-agent-field-task").fill("Invite eva@example.com");
      await page.getByTestId("ai-agent-start").click();
    };
    await start();
    await expect(page.getByTestId("ai-run-call")).toContainText("eva@example.com");
    await page.getByTestId("ai-run-changes").click();
    // The (i) of the new field can appear right under the pointer and open its note (WebKit does): the form is judged
    // as it is, with nothing hovered
    await page.mouse.move(0, 0);
    await expect(
      page.getByRole("button", { name: "More about What should change?" }),
    ).toHaveAttribute("aria-expanded", "false");
    await expectNoViolations(page, "asking for a change");
    await page.getByTestId("ai-run-changes-text").fill("as an administrator");
    await page.getByTestId("ai-run-changes-send").click();
    // Proposed again with the change, and still nothing done
    await expect(page.getByTestId("ai-run-call")).toContainText("as an administrator");
    await expect(page.getByTestId("ai-run-steps")).toContainText(
      "You asked for a change: Invite a member",
    );
    expect((await aiMock(request, {})).invited).toEqual([]);

    // The person forgot it and asks for the same: the form points to the run that waits
    await start();
    const same = page.getByTestId("ai-agent-same");
    await expect(same).toContainText("This same work is already being done.");
    await same.getByRole("link", { name: "Open it" }).click();
    await expect(page).toHaveURL(/\/ai\/runs\/run-1$/);
    await page.getByTestId("ai-run-approve").click();
    await expect(page.getByTestId("ai-run-output")).toHaveText("I invited eva@example.com.");
  });

  test("a run that reaches its cap pauses, and goes on with the same cap again", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true, agents: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/agents/meeting-summary");
    await page.getByTestId("ai-agent-field-notes").fill("Ana sends the quote on Friday.");
    await page.getByTestId("ai-agent-cap").fill("abc");
    await page.getByTestId("ai-agent-start").click();
    await expect(page.getByText("Write a whole number from 1 to 100000.")).toBeVisible();
    await page.getByTestId("ai-agent-cap").fill("5");
    await page.getByTestId("ai-agent-start").click();

    await expect(page.getByTestId("ai-run-decision")).toContainText(
      "It reached the cap of this run",
    );
    await expect(page.getByTestId("ai-run-decision")).toContainText("It used 3 of 5 credits.");
    // What its next step holds does not fit in what is left of the cap: the card says it
    await expect(page.getByTestId("ai-run-decision")).toContainText("Its next step needs about 3.");
    await expect(page.getByTestId("ai-run-credits")).toHaveText("3 of 5 credits of the cap");
    await expectNoViolations(page, "run at its cap");
    await page.getByTestId("ai-run-more").click();
    await expect(page.getByTestId("ai-run-output")).toContainText("Ana sends the quote on Friday.");
    await expect(page.getByTestId("ai-run-credits")).toHaveText("6 of 10 credits of the cap");
  });

  test("a failed run says why, and Retry finishes it", async ({ page, request }) => {
    await aiMock(request, { on: true, agents: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/ai/agents/app-task");
    await page.getByTestId("ai-agent-field-task").fill("fail once, then count the members");
    await page.getByTestId("ai-agent-start").click();
    await expect(page.getByTestId("ai-run-failed")).toContainText("The AI did not answer.");
    await expectNoViolations(page, "failed run");

    await open(page, "/ai/runs");
    await expect(page.getByTestId("ai-run-run-1")).toContainText("Failed: The AI did not answer.");
    await page.getByTestId("ai-run-retry-run-1").click();
    await expect(page).toHaveURL(/\/ai\/runs\/run-1$/);
    await expect(page.getByTestId("ai-run-output")).toHaveText("Your company has 3 members.");
  });

  test("a task against the rules of the company does not start", async ({ page, request }) => {
    await aiMock(request, { on: true, agents: "on" });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    const card = page.getByTestId("ai-rules");
    const competitors = card.getByRole("textbox", { name: "Competitors" });
    await competitors.fill("Acme Bread");
    await competitors.press("Enter");
    await page.getByTestId("ai-rules-message").fill("I only help with the bakery.");
    await page.getByTestId("ai-rules-save").click();
    await expect(card.getByText("Saved.")).toBeVisible();

    await open(page, "/ai/agents/app-task");
    await page.getByTestId("ai-agent-field-task").fill("Compare our prices with Acme Bread");
    await page.getByTestId("ai-agent-start").click();
    await expect(page.getByTestId("ai-agent-failed")).toHaveText("I only help with the bakery.");
    await expect(page).toHaveURL(/\/ai\/agents\/app-task$/);
  });
});
