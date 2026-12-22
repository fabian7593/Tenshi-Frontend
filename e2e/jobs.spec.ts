import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn, visible } from "./helpers";

/*
  Phase 4 (spec 130, d7): the tasks. Everyone sees what they started, in words ("My tasks": waiting, working, done,
  failed); the super admin sees every task of the platform ("Background tasks"), retries the failed ones and cancels the
  ones that did not start. A company admin never sees the tasks of the platform. `/__jobs` turns the queue on; it seeds
  tasks of Mia and Olga in Acme, one of Olga in Globex, and two jobs of the platform.
*/

const MEMBER = "mia.member@example.com";

const jobsMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}/__jobs`, { data });

const lineOf = (page: Page, title: string) => page.getByRole("listitem").filter({ hasText: title });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("my tasks (everyone)", () => {
  test("a person sees only what they started, in this company, in words", async ({
    page,
    request,
  }) => {
    await jobsMock(request, { on: true });
    await signIn(page, MEMBER);
    await visible(page, "link", "My tasks", true).click();
    await expect(page).toHaveURL(/\/tasks$/);
    await expect(page.getByRole("heading", { level: 1, name: "My tasks" })).toBeVisible();
    const done = lineOf(page, "Import: customers.csv");
    await expect(done.getByText("Done")).toBeVisible();
    await expect(done.getByText("120 added, 3 with errors.")).toBeVisible();
    await expect(done.getByRole("link", { name: "Download the rows with errors" })).toBeVisible();
    await expect(lineOf(page, "Import: products.csv").getByText("Working")).toBeVisible();
    // Not the tasks of somebody else of the same company, nor the jobs of the platform
    await expect(page.getByText("old-list.csv")).toHaveCount(0);
    await expect(page.getByText("webhook.deliver")).toHaveCount(0);
    await expectNoViolations(page, "my tasks");
  });

  test("the filter by state, and the empty state says what the page is for", async ({
    page,
    request,
  }) => {
    await jobsMock(request, { on: true });
    await signIn(page, MEMBER);
    await open(page, "/tasks");
    await page
      .getByRole("navigation", { name: "Show tasks" })
      .getByRole("link", { name: "Failed" })
      .click();
    await expect(page).toHaveURL(/state=failed/);
    await expect(page.getByText("No tasks in this state")).toBeVisible();
    await page.getByRole("link", { name: "See every task" }).click();
    await expect(page.getByText("Import: customers.csv")).toBeVisible();
  });

  test("an owner sees the failed task with a reason, and only in the company where it ran", async ({
    page,
    request,
  }) => {
    await jobsMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/tasks");
    const failed = lineOf(page, "Import: old-list.csv");
    await expect(failed.getByText("Failed")).toBeVisible();
    await expect(
      failed.getByText("The file has no rows. Check that it is the right file."),
    ).toBeVisible();
    // The task of Globex is not of Acme
    await expect(page.getByText("globex-team.csv")).toHaveCount(0);
    // Nothing technical for a person
    await expect(page.getByText("Error: empty file")).toHaveCount(0);
  });

  test("with the queue off there is no My tasks", async ({ page }) => {
    await signIn(page, MEMBER);
    await expect(visible(page, "link", "My tasks")).toHaveCount(0);
    expect((await page.goto("/tasks"))?.status()).toBe(404);
  });
});

test.describe("background tasks (super admin)", () => {
  test("the super admin sees every task, retries a failed one and cancels one that did not start", async ({
    page,
    request,
  }) => {
    await jobsMock(request, { on: true });
    await signIn(page, USERS.superAdmin);
    await visible(page, "link", "Background tasks", true).click();
    await expect(page).toHaveURL(/\/platform\/jobs$/);
    await expect(page.getByText("Import: old-list.csv")).toBeVisible();
    await expect(page.getByText("Import: globex-team.csv")).toBeVisible();
    await expect(page.getByText("Started by mia member in Acme Inc.").first()).toBeVisible();
    // A job of the system: its type in words is its title, and the details stay folded
    const webhook = lineOf(page, "Task: Tell another tool (webhook)");
    await expect(webhook.getByText("Started by the platform")).toBeVisible();
    // A task that failed says what to do
    await expect(webhook).toContainText("Its owner sees why, and what to do, in Webhooks.");
    await expect(webhook.getByText("HTTP 500 from the receiver")).toBeHidden();
    await webhook.getByText("Technical details").click();
    await expect(webhook.getByText("HTTP 500 from the receiver")).toBeVisible();
    await expectNoViolations(page, "the background tasks");

    await webhook.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByText("The task will run again.").first()).toBeVisible();
    await expect(
      lineOf(page, "Task: Tell another tool (webhook)").getByText("Waiting"),
    ).toBeVisible();

    const email = lineOf(page, "Task: Send an email");
    await email.getByRole("button", { name: "Cancel" }).click();
    const confirm = page.getByRole("dialog", { name: "Cancel this task?" });
    await expect(confirm.getByText("Cancel this task?")).toBeVisible();
    await confirm.getByRole("button", { name: "Cancel task" }).click();
    await expect(page.getByText("The task was canceled.").first()).toBeVisible();
    await expect(lineOf(page, "Task: Send an email").getByText("Canceled")).toBeVisible();
  });

  test("a company admin never sees the tasks of the platform", async ({ page, request }) => {
    await jobsMock(request, { on: true });
    await signIn(page, USERS.owner);
    await expect(visible(page, "link", "Background tasks")).toHaveCount(0);
    await open(page, "/platform/jobs");
    await expect(page.getByText("You don't have access")).toBeVisible();
    await expect(page.getByText("webhook.deliver")).toHaveCount(0);
  });
});
