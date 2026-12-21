import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  LANGUAGES,
  THEMES,
  USERS,
  mockCalls,
  open,
  overflow,
  resetMock,
  signIn,
  speak,
  useTheme,
} from "./helpers";

/** Step 6b, what runs by itself: `/__schedules` of the mock turns the module on and says how the next run ends. */
interface Kept {
  schedules: Record<string, unknown>[];
}
const schedulesMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__schedules`, { data })).json() as Promise<Kept>;

const dialogOf = (page: Page) => page.getByRole("dialog");
/** The dashboard of the team, every day at eight: the shortest one. */
async function scheduleTheTeam(page: Page): Promise<void> {
  await open(page, "/schedules?new=dashboard:team");
  await page.getByTestId("schedule-save").click();
  await expect(page.getByTestId("schedule-1")).toBeVisible();
}
const optionsOf = (page: Page, title: string) =>
  page.getByRole("button", { name: `Options of “${title}”` });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await request.post(`${E2E.mockUrl}/__ai`, {
    data: { on: true, agents: "on", app: "on", tasks: "on" },
  });
  await request.post(`${E2E.mockUrl}/__reports`, { data: { on: true } });
  await schedulesMock(request, { on: true });
});

test.describe("what runs by itself (step 6b)", () => {
  test("a task is scheduled from its card, for some days of the week", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/ai/tasks");
    await page.getByRole("button", { name: "Schedule “Write an email”" }).click();
    await expect(page).toHaveURL(/\/schedules\?new=task:write-email$/);
    const dialog = dialogOf(page);
    await expect(dialog.getByRole("combobox", { name: "What" })).toContainText("Write an email");
    await expectNoViolations(page, "the window of a schedule");
    await page.getByTestId("schedule-save").click();
    await expect(dialog.getByText("Fill this in.")).toHaveCount(2);
    await dialog.getByTestId("task-field-recipient").fill("Ana");
    await dialog.getByTestId("task-field-topic").fill("what we did this week");
    await dialog.getByRole("combobox", { name: "How often" }).click();
    await page.getByRole("option", { name: "Some days of the week" }).click();
    // Monday comes chosen: without any day it says so
    await dialog.getByRole("button", { name: "Monday" }).click();
    await page.getByTestId("schedule-save").click();
    await expect(dialog.getByText("Choose one day at least.")).toBeVisible();
    await dialog.getByRole("button", { name: "Friday" }).click();
    await dialog.getByRole("button", { name: "Monday" }).click();
    await dialog.getByTestId("schedule-time").fill("18:00");
    await dialog.getByText("More options").click();
    await dialog.getByRole("combobox", { name: "On the clock of" }).click();
    await page.getByPlaceholder("Search a city").fill("costa");
    await page.getByRole("option", { name: "America/Costa Rica" }).click();
    await page.getByTestId("schedule-save").click();
    const card = page.getByTestId("schedule-1");
    await expect(card.getByTestId("schedule-when")).toHaveText(
      /Every Monday and Friday · 6:00\sPM/,
    );
    await expect(card).toContainText("Ana · what we did this week");
    await expect(page).toHaveURL(/\/schedules$/);
    await expectNoViolations(page, "what is scheduled");
    expect((await schedulesMock(request)).schedules).toEqual([
      expect.objectContaining({
        owner: USERS.owner,
        kind: "task",
        target_id: "write-email",
        options: { values: { recipient: "Ana", topic: "what we did this week" } },
        frequency: "weekly",
        days: [1, 5],
        time: "18:00",
        time_zone: "America/Costa_Rica",
        max_credits: 50,
      }),
    ]);
  });

  test("what is written in the window runs by itself, and once now to see its result", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/schedules");
    await expect(page.getByTestId("schedule-how")).toContainText("even if nobody has the app open");
    await expectNoViolations(page, "nothing scheduled");
    await page.getByTestId("schedule-new").click();
    const dialog = dialogOf(page);
    await dialog.getByTestId("schedule-written").fill("Tell me who joined the team this week");
    await dialog.getByRole("switch", { name: "Web" }).click();
    await expect(dialog.getByTestId("schedule-summary")).toContainText(
      "It runs by itself, even with the app closed.",
    );
    await expectNoViolations(page, "the window where it is written");
    await page.getByTestId("schedule-save-run").click();
    const card = page.getByTestId("schedule-1");
    await expect(card).toContainText("Tell me who joined the team this week");
    await expect(card.getByTestId("schedule-run-status")).toHaveText("Done", { timeout: 15_000 });
    expect((await schedulesMock(request)).schedules).toEqual([
      expect.objectContaining({ kind: "task", target_id: "1", frequency: "daily" }),
    ]);
    // It is one of their tasks, to change what it asks
    await open(page, "/ai/tasks");
    await expect(page.getByText("Tell me who joined the team this week").first()).toBeVisible();
  });

  test("a dashboard keeps the period it is seen with and goes by email as a file", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/reports/team?period=last_month");
    await page.getByTestId("board-more").click();
    await page.getByRole("menuitem", { name: "Schedule" }).click();
    const dialog = dialogOf(page);
    await expect(dialog.getByRole("combobox", { name: "Dates" })).toContainText("Last month");
    await dialog.getByRole("combobox", { name: "File in the email" }).click();
    await page.getByRole("option", { name: "Excel" }).click();
    await page.getByTestId("schedule-save").click();
    await expect(page.getByTestId("schedule-1")).toContainText("By email, with Excel");
    expect((await schedulesMock(request)).schedules).toEqual([
      expect.objectContaining({
        kind: "dashboard",
        options: { period: "last_month", file: "xlsx" },
        max_credits: null,
      }),
    ]);
  });

  test("it runs now, its result arrives to the card by itself, and the history keeps it", async ({
    page,
  }) => {
    await signIn(page, USERS.owner);
    await scheduleTheTeam(page);
    const card = page.getByTestId("schedule-1");
    await expect(card).toContainText("It has not run yet.");
    await page.getByRole("button", { name: "Run now: The team" }).click();
    await expect(card.getByTestId("schedule-run-status")).toHaveText("In line");
    await expect(card.getByTestId("schedule-run-status")).toHaveText("Done", { timeout: 15_000 });
    await expect(card.getByRole("link", { name: "Open the dashboard" })).toHaveAttribute(
      "href",
      "/reports/team",
    );
    await optionsOf(page, "The team").click();
    await page.getByRole("menuitem", { name: "History" }).click();
    await expect(page.getByTestId("schedule-runs").getByRole("listitem")).toHaveCount(1);
    await expect(page.getByTestId("schedule-runs")).toContainText("Run by hand");
    await expectNoViolations(page, "the history of a schedule");
  });

  test("one that wants to change something waits for the person, and another that failed says why", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/schedules?new=task:team-summary");
    await page.getByTestId("schedule-save").click();
    const status = page.getByTestId("schedule-run-status");
    await schedulesMock(request, { ending: { status: "waiting", reason: null } });
    const runNow = () => page.getByRole("button", { name: "Run now: My team at a glance" }).click();
    await runNow();
    await expect(status).toHaveText("Waiting for you", { timeout: 15_000 });
    await expect(page.getByRole("link", { name: "Review and approve" })).toHaveAttribute(
      "href",
      "/ai/chat/1",
    );
    // Another one does not begin while the last one waits
    await runNow();
    await expect(
      page.getByText("The time before is still running or waits for your approval.").first(),
    ).toBeVisible();
    await schedulesMock(request, { off: "failures" });
    await page.reload();
    await expect(page.getByTestId("schedule-next")).toContainText("Turned off");
    await expect(page.getByText(/It failed several times in a row/)).toBeVisible();
    await page.getByRole("switch", { name: /runs by itself/ }).click();
    await expect(page.getByTestId("schedule-next")).toContainText("Next:");
    await expect(page.getByText(/It failed several times in a row/)).toHaveCount(0);
  });

  test("it is edited and deleted, and the most of each person is said", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await schedulesMock(request, { mine: 1 });
    await scheduleTheTeam(page);
    await expect(page.getByText("1 of 1", { exact: true })).toBeVisible();
    await expect(page.getByTestId("schedule-new")).toHaveCount(0);
    // The button of a task still opens the window: the backend says the limit
    await open(page, "/schedules?new=task:team-summary");
    await page.getByTestId("schedule-save").click();
    await expect(dialogOf(page).getByText(/You already have 1 scheduled/)).toBeVisible();
    await dialogOf(page).getByRole("button", { name: "Cancel" }).click();
    await optionsOf(page, "The team").click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await dialogOf(page).getByRole("combobox", { name: "How often" }).click();
    await page.getByRole("option", { name: "Once a month" }).click();
    await dialogOf(page).getByRole("combobox", { name: "Day of the month" }).click();
    // The last day is far down a long list, which WebKit cannot always click: End goes to it with the keyboard
    await expect(page.getByRole("option", { name: "1", exact: true })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("option", { name: "31", exact: true })).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(dialogOf(page).getByRole("combobox", { name: "Day of the month" })).toContainText(
      "31",
    );
    await expect(
      dialogOf(page).getByText("In a shorter month it runs on its last day."),
    ).toBeVisible();
    await page.getByTestId("schedule-save").click();
    await expect(page.getByTestId("schedule-when")).toContainText(
      "Day 31 of each month, or its last day",
    );
    await optionsOf(page, "The team").click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await page.getByRole("button", { name: "Delete", exact: true }).click();
    await expect(page.getByText("Nothing scheduled yet")).toBeVisible();
  });

  test("without the module there is no page, no menu entry and no button", async ({
    page,
    request,
  }) => {
    await schedulesMock(request, { on: false });
    await signIn(page, USERS.owner);
    await open(page, "/ai/tasks");
    await expect(page.getByTestId("task-board")).toBeVisible();
    await expect(page.getByRole("button", { name: /^Schedule/ })).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Scheduled" })).toHaveCount(0);
    await open(page, "/reports/team");
    await page.getByTestId("board-more").click();
    await expect(page.getByRole("menuitem", { name: "Make a copy" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Schedule" })).toHaveCount(0);
    await page.keyboard.press("Escape");
    expect((await page.goto("/schedules"))?.status()).toBe(404);
  });

  test("on a phone, in the five languages, nothing goes out of the page", async ({ page }) => {
    test.setTimeout(150_000);
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, USERS.owner);
    await scheduleTheTeam(page);
    for (const language of LANGUAGES) {
      // Without the window of the turn before: it covers the menu of the language
      await open(page, "/schedules");
      await speak(page, language);
      await expect(page.getByTestId("schedule-1")).toBeVisible();
      expect(await overflow(page), `list in ${language}`).toBeLessThanOrEqual(0);
      await open(page, "/schedules?new=task:write-email");
      await expect(page.getByTestId("schedule-dialog")).toBeVisible();
      expect(await overflow(page), `window in ${language}`).toBeLessThanOrEqual(0);
    }
  });

  for (const theme of THEMES) {
    test(`the list and the window can be read and used, ${theme}`, async ({ page }) => {
      await useTheme(page, theme);
      await page.setViewportSize({ width: 360, height: 740 });
      await signIn(page, USERS.owner);
      await scheduleTheTeam(page);
      await expectNoViolations(page, `the schedules on a phone, ${theme}`);
      await open(page, "/schedules?new=task:write-email");
      await expect(page.getByTestId("schedule-dialog")).toBeVisible();
      await expectNoViolations(page, `the window of a schedule on a phone, ${theme}`);
    });
  }
});

test.describe("a link of an email opens in its company", () => {
  const twoCompanies = "ivan.invited@example.com";

  test("in the company of the person it goes straight to the page", async ({ page }) => {
    await signIn(page, USERS.owner);
    await page.goto("/open?company=org-1&to=/reports/team%3Fperiod%3Dlast_month");
    await expect(page).toHaveURL(/\/reports\/team\?period=last_month$/);
  });

  test("of another one, it says whose it is and changes only with the button", async ({
    page,
    request,
  }) => {
    await signIn(page, twoCompanies);
    await expect(page).toHaveURL(/\/welcome$/);
    await page.getByRole("button", { name: "Join Acme Inc." }).click();
    await expect(page).toHaveURL(/\/app$/);
    await open(page, "/open?company=org-9&to=/schedules");
    await expect(
      page.getByRole("heading", { name: "This belongs to another company" }),
    ).toBeVisible();
    await expectNoViolations(page, "a link of another company");
    const entered = async () =>
      (await mockCalls(request)).filter((call) => call.path === "/me/organization").length;
    const before = await entered();
    await page.getByTestId("open-in-company").click();
    await expect(page.getByText("You are not in that company")).toBeVisible();
    expect(await entered()).toBe(before + 1);
    await page.getByRole("link", { name: "Stay where I am" }).click();
    await expect(page).toHaveURL(/\/app$/);
  });

  test("a page of another site is never opened", async ({ page }) => {
    await signIn(page, USERS.owner);
    for (const to of ["https://evil.example.com", "//evil.example.com", "javascript:alert(1)"]) {
      await page.goto(`/open?company=org-1&to=${encodeURIComponent(to)}`);
      await expect(page).toHaveURL(/\/app$/);
    }
  });

  test("after signing in the person gets to the page of the link", async ({ page }) => {
    await page.goto("/open?company=org-1&to=/schedules");
    await expect(page).toHaveURL(/\/sign-in\?returnTo=/);
    await signIn(page, USERS.owner, new URL(page.url()).pathname + new URL(page.url()).search);
    await expect(page).toHaveURL(/\/schedules$/);
  });
});
