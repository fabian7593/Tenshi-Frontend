import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn } from "./helpers";

/** Phase 4, step 6 (spec 130): the Email screen and the announcements of the super admin. */
interface Kept {
  on: boolean;
  announcements: {
    subject: string;
    audience: string;
    audience_ids: string[];
    recipients: number;
  }[];
  tests: string[];
}
const emailMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__email`, { data })).json() as Promise<Kept>;

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await emailMock(request, { on: true });
});

test.describe("the Email screen (phase 4)", () => {
  test("says in words whether email works and sends a test to the super admin", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/email");
    await expect(page.getByRole("heading", { level: 1, name: "Email" })).toBeVisible();
    const status = page.getByTestId("email-status");
    await expect(status.getByText("Working")).toBeVisible();
    await expect(status.getByText("hello@example.com")).toBeVisible();
    await expectNoViolations(page, "the Email screen");
    await status.getByRole("button", { name: "Send a test email" }).click();
    await expect(page.getByText(`Test email sent to ${USERS.superAdmin}`).first()).toBeVisible();
    expect((await emailMock(request)).tests).toEqual([USERS.superAdmin]);
  });

  test("tells what is missing when email is not set up", async ({ page, request }) => {
    await emailMock(request, { state: "not_configured" });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/email");
    await expect(page.getByTestId("email-status").getByText("Not set up")).toBeVisible();
    await page.getByRole("button", { name: "Send a test email" }).click();
    await expect(
      page
        .getByText(
          "The test did not go out: the email service is not connected yet. The person who maintains the app connects it.",
        )
        .first(),
    ).toBeVisible();
  });

  test("an announcement to some companies: count, preview in each language, then send", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/email");
    await expect(page.getByText("No announcements yet")).toBeVisible();
    await page.getByRole("link", { name: "New announcement" }).first().click();
    await expect(page).toHaveURL(/\/platform\/email\/new$/);
    const composer = page.getByTestId("announcement-composer");

    // Who gets it: no company chosen yet, then two found by name
    await composer.getByRole("radio", { name: /The people of some companies/ }).check();
    await composer.getByRole("button", { name: "Next" }).click();
    await expect(composer.getByText("Choose at least one plan or company.")).toBeVisible();
    await composer.getByRole("checkbox", { name: "Corner Bakery" }).check();
    await composer.getByRole("checkbox", { name: "North Clinic" }).check();
    await expect(composer.getByText("2 companies chosen")).toBeVisible();
    await composer.getByRole("button", { name: "Next" }).click();

    // What it says: a language needs both lines
    await composer.getByRole("textbox", { name: "Subject" }).fill("New: reports by week");
    await composer.getByRole("button", { name: "Next" }).click();
    await expect(
      composer.getByText("Each language you use needs both a subject and a message."),
    ).toBeVisible();
    await composer
      .getByRole("textbox", { name: "Message" })
      .fill("From today you can see your reports by week.");
    await composer.getByRole("tab", { name: /Español/ }).click();
    await composer.getByRole("textbox", { name: "Subject" }).fill("Nuevo: reportes por semana");
    await composer
      .getByRole("textbox", { name: "Message" })
      .fill("Desde hoy puedes ver tus reportes por semana.");
    await composer.getByRole("button", { name: "Next" }).click();

    // The check: how many, in which language, and the email of each language
    await expect(composer.getByTestId("recipients")).toHaveText("4 people get it");
    await expect(composer.locator('iframe[title="Preview of the email in English"]')).toBeVisible();
    await expectNoViolations(page, "the check of an announcement");
    await composer.getByRole("button", { name: "Send announcement" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("4 people get it by email.", { exact: false })).toBeVisible();
    await dialog.getByRole("button", { name: "Send to 4 people" }).click();

    await expect(page).toHaveURL(/\/platform\/email$/);
    await expect(page.getByTestId("announcements").getByText("New: reports by week")).toBeVisible();
    const kept = await emailMock(request);
    expect(kept.announcements).toHaveLength(1);
    expect(kept.announcements[0]).toMatchObject({
      audience: "companies",
      audience_ids: ["org-bakery", "org-clinic"],
      recipients: 4,
    });
  });

  test("a company admin never opens the Email screen nor sees it in the menu", async ({ page }) => {
    await signIn(page, USERS.owner);
    await expect(page.getByRole("link", { name: "Email", exact: true })).toHaveCount(0);
    await open(page, "/platform/email");
    await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
    await open(page, "/platform/email/new");
    await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
  });
});
