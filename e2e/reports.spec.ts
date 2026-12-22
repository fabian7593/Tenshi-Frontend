import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  LANGUAGES,
  USERS,
  mockCalls,
  open,
  overflow,
  reload,
  resetMock,
  signIn,
  speak,
  useTheme,
} from "./helpers";

/** Step 6, the dashboards: `/__reports` of the mock turns the module on; a small engine answers each query for real. */
interface MockState {
  exports: { format: string; title: string; items: number; period: unknown }[];
  boards: { title: string; origin: string; roles: string[] | null; widgets: { title: string }[] }[];
}
const reportsMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__reports`, { data })).json() as Promise<MockState>;

const titles = (page: Page) => page.getByTestId("board-grid").locator("h2").allInnerTexts();
const optionsOf = (page: Page, title: string) =>
  page.getByRole("button", { name: `Options of “${title}”` });

async function newBoard(page: Page, title: string): Promise<void> {
  await open(page, "/reports");
  await page.getByTestId("board-new").first().click();
  await page.getByTestId("board-title").fill(title);
  await page.getByTestId("board-save").click();
  await expect(page).toHaveURL(/\/reports\/\d+$/);
}
async function askFor(page: Page, question: string): Promise<void> {
  await page.getByTestId("chart-question").fill(question);
  await page.getByTestId("chart-ask").click();
  await expect(page.getByTestId("chart-preview")).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await reportsMock(request, { on: true });
});

test.describe("the dashboards (step 6)", () => {
  test("a dashboard of the app draws its numbers, and one broken chart does not stop the rest", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/reports");
    await expect(page.getByText("You have no reports of your own yet")).toBeVisible();
    await expectNoViolations(page, "dashboards");
    await page.getByRole("link", { name: "The team", exact: true }).click();
    await expect(page).toHaveURL(/\/reports\/team$/);
    await expect(page.getByTestId("widget-people")).toContainText("4");
    const roles = page.getByTestId("widget-roles").getByTestId("figure-bar");
    await expect(roles).toHaveCount(3);
    await expect(roles.first()).toHaveAttribute("aria-label", "Member: 2");
    await expect(page.getByTestId("widget-last")).toContainText("Mateo Reyes");
    await expect(page.getByTestId("widget-gone-problem")).toContainText("no longer exists");
    // The one of the app is not changed here: it is copied
    await expect(page.getByTestId("chart-add")).toHaveCount(0);
    await expectNoViolations(page, "a dashboard of the app");
  });

  test("the bars are read with the arrows, and the table has the same numbers", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/reports/team");
    const card = page.getByTestId("widget-roles");
    const bars = card.getByTestId("figure-bar");
    await bars.first().focus();
    await page.keyboard.press("ArrowDown");
    await expect(bars.nth(1)).toBeFocused();
    await card.getByText("See it as a table").click();
    await expect(card.getByRole("row")).toHaveCount(4);
  });

  test("a chart is asked in words, changed with another question and kept", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await newBoard(page, "My month");
    await expectNoViolations(page, "an empty dashboard");
    await page.getByTestId("chart-add").click();
    await askFor(page, "how many people joined each month");
    await expect(page.getByTestId("chart-title")).toHaveValue("People who joined each month");
    await expectNoViolations(page, "a new chart");
    await askFor(page, "now by role");
    await expect(page.getByTestId("chart-title")).toHaveValue(
      "People who joined each month by role",
    );
    await page.getByTestId("chart-save").click();
    await expect(page.getByTestId("chart-dialog")).toHaveCount(0);
    expect(await titles(page)).toEqual(["People who joined each month by role"]);
    await reload(page);
    await expect(page.getByTestId("widget-w1")).toContainText("Manager");
    expect((await reportsMock(request)).boards[0]).toMatchObject({ origin: "mine", roles: null });
  });

  test("what the data does not have is said, and the chart is made by hand", async ({ page }) => {
    await signIn(page, USERS.owner);
    await newBoard(page, "By hand");
    await page.getByTestId("chart-add").click();
    await page.getByTestId("chart-question").fill("what is the weather tomorrow");
    await page.getByTestId("chart-ask").click();
    const dialog = page.getByTestId("chart-dialog");
    await expect(dialog).toContainText("That is not in the data the app has");
    await page.getByTestId("chart-start-by-hand").click();
    await expect(page.getByTestId("query-form")).toBeVisible();
    await expect(page.getByTestId("chart-preview")).toBeVisible();
    await page.getByTestId("hand-groups-add").click();
    await page.getByTestId("hand-groups").getByRole("combobox").first().click();
    await page.getByRole("option", { name: "Role", exact: true }).click();
    await expect(dialog.getByTestId("figure-bar").first()).toBeVisible();
    await expectNoViolations(page, "a chart by hand");
    await page.getByTestId("chart-save").click();
    await expect(page.getByTestId("widget-w1")).toBeVisible();
  });

  test("without the AI the form is there from the start, and nobody is told to ask", async ({
    page,
    request,
  }) => {
    await reportsMock(request, { ai: false });
    await signIn(page, USERS.owner);
    await newBoard(page, "No AI");
    await page.getByTestId("chart-add").click();
    await expect(page.getByTestId("query-form")).toBeVisible();
    await expect(page.getByTestId("chart-question")).toHaveCount(0);
  });

  test("charts move, change their size and go away; the dashboard is renamed and deleted", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await newBoard(page, "Mine");
    for (const question of ["who joined each month", "the AI credits of each day"]) {
      await page.getByTestId("chart-add").click();
      await askFor(page, question);
      await page.getByTestId("chart-save").click();
      await expect(page.getByTestId("chart-dialog")).toHaveCount(0);
    }
    const [joined, credits] = ["People who joined each month", "AI credits by day"] as const;
    expect(await titles(page)).toEqual([joined, credits]);
    await optionsOf(page, credits).click();
    await page.getByRole("menuitem", { name: "Move before" }).click();
    await expect.poll(() => titles(page)).toEqual([credits, joined]);
    await optionsOf(page, joined).click();
    await page.getByRole("menuitem", { name: "Remove" }).click();
    await page.getByRole("button", { name: "Remove", exact: true }).click();
    await expect.poll(() => titles(page)).toEqual([credits]);

    await page.getByTestId("board-more").click();
    await page.getByRole("menuitem", { name: "Change the details" }).click();
    await page.getByTestId("board-title").fill("The credits");
    await expect(page.getByRole("dialog")).toContainText("To share it with the team, make a copy");
    await page.getByTestId("board-save").click();
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("The credits");

    // Mine stays mine; the copy is the one of the company
    await page.getByTestId("board-more").click();
    await page.getByRole("menuitem", { name: "Make a copy" }).click();
    // The window says it makes a copy, not a new dashboard
    await expect(page.getByRole("dialog", { name: "A copy of «The credits»" })).toBeVisible();
    await page.getByRole("radio", { name: "Only some roles" }).click();
    await page.getByRole("checkbox", { name: "Support" }).check();
    await expectNoViolations(page, "who sees a dashboard");
    await page.getByTestId("board-save").click();
    await expect(page).toHaveURL(/\/reports\/2/);
    const boards = (await reportsMock(request)).boards;
    expect(boards.map((board) => [board.title, board.origin, board.roles])).toEqual([
      ["The credits", "mine", null],
      ["The credits (copy)", "company", ["support"]],
    ]);

    await page.getByTestId("board-more").click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page).toHaveURL(/\/reports$/);
    await expect(page.getByTestId("board-group-company")).toHaveCount(0);
    expect((await reportsMock(request)).boards).toHaveLength(1);
  });

  test("the period of a dashboard stays in the address, and a copy of one of the app is mine", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/reports/team?period=this_month");
    await expect(page.getByTestId("widget-people")).toContainText("2");
    await page.getByRole("combobox", { name: "Period" }).click();
    await page.getByRole("option", { name: "Last 7 days" }).click();
    await expect(page).toHaveURL(/period=last_7_days/);
    await expect(page.getByTestId("widget-people")).toContainText("1");

    // Any number of days, weeks, months or years: it starts from the one that was chosen
    await page.getByRole("combobox", { name: "Period" }).click();
    await page.getByRole("option", { name: "The last…" }).click();
    const many = page.getByRole("textbox", { name: "How many" });
    await expect(many).toHaveValue("7");
    await many.fill("45");
    await many.press("Enter");
    await expect(page).toHaveURL(/period=last_45_days/);
    await page.getByRole("combobox", { name: "Of what" }).click();
    await page.getByRole("option", { name: "Months" }).click();
    await expect(page).toHaveURL(/period=last_45_months/);
    await page.reload();
    await expect(page.getByRole("textbox", { name: "How many" })).toHaveValue("45");

    await page.getByTestId("board-more").click();
    await page.getByRole("menuitem", { name: "Make a copy" }).click();
    await expect(page.getByTestId("board-title")).toHaveValue("The team (copy)");
    await page.getByTestId("board-save").click();
    await expect(page).toHaveURL(/\/reports\/1/);
    await expect(page.getByTestId("chart-add")).toBeVisible();
    expect((await reportsMock(request)).boards[0]?.widgets).toHaveLength(5);
  });

  test("a dashboard is downloaded with the period on the screen", async ({ page, request }) => {
    await signIn(page, USERS.owner);
    await open(page, "/reports/team?period=this_month");
    await page.getByTestId("board-download").click();
    const [file] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("menuitem", { name: "Excel" }).click(),
    ]);
    expect(file.suggestedFilename()).toBe("report-2026-12-15.xlsx");
    const [sent] = (await reportsMock(request)).exports;
    expect(sent).toMatchObject({ format: "xlsx", title: "The team", period: "this_month" });
  });

  test("without the permission there is no page, no menu entry and no call for the data", async ({
    page,
    request,
  }) => {
    await reportsMock(request, { without: [USERS.owner] });
    await signIn(page, USERS.owner);
    await open(page, "/reports/team");
    await expect(page.getByTestId("board-grid")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Reports" })).toHaveCount(0);
    const calls = await mockCalls(request);
    expect(calls.filter((call) => call.path.startsWith("/reports/"))).toEqual([]);
  });

  test("a chart of the chat is drawn under the answer, after a reload too, and is saved", async ({
    page,
    request,
  }) => {
    await request.post(`${E2E.mockUrl}/__ai`, { data: { on: true, agents: "on", app: "on" } });
    await signIn(page, USERS.owner);
    await open(page, "/ai/chat");
    const box = page.getByRole("textbox").last();
    await box.fill("Make a chart of who joined");
    await box.press("Enter");
    const card = page.getByTestId("report-card");
    await expect(card).toContainText("People who joined each month");
    await expect(page.getByTestId("chat-used-app")).toContainText("Read the data");
    await expectNoViolations(page, "a chart in the chat");
    await page.reload();
    await card.getByTestId("report-card-save").click();
    await page.getByTestId("save-chart-name").fill("From the chat");
    await page.getByTestId("save-chart-save").click();
    await page.getByRole("link", { name: "Open the report" }).click();
    await expect(page).toHaveURL(/\/reports\/1$/);
    await expect(page.getByTestId("widget-w1")).toContainText("People who joined each month");
  });

  test("fits a phone in the five languages, dark and light", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.owner);
    for (const language of LANGUAGES) {
      await speak(page, language);
      for (const path of ["/reports", "/reports/team"]) {
        await open(page, path);
        expect(await overflow(page), `${language} ${path}`).toBeLessThanOrEqual(0);
      }
    }
    await useTheme(page, "light");
    await open(page, "/reports/team");
    await expectNoViolations(page, "a dashboard on a phone, light");
  });
});
