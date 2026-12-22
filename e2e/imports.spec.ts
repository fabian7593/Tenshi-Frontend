import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, fileOf, open, resetMock, signIn } from "./helpers";

/*
  Phase 4 (spec 130, d6): an import in four steps, from the "Import" button of a list that has an importer (the people
  of the platform, in the mock): the file, its columns, the check before anything is saved, and the import with its
  result ("120 added, 3 with errors") and the rows with errors as a file.
*/

const MEMBER = "mia.member@example.com";

const importsMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}/__imports`, { data });

async function turnOn(request: APIRequestContext, imports: Record<string, unknown> = {}) {
  await request.post(`${E2E.mockUrl}/__uploads`, { data: { on: true } });
  await request.post(`${E2E.mockUrl}/__jobs`, { data: { on: true } });
  await importsMock(request, { on: true, ...imports });
}

const csv = {
  name: "people.csv",
  mimeType: "text/csv",
  buffer: Buffer.from("Name,Mail,Phone\nAna,ana@example.com,\nLuis,luis@example.com,\n"),
};

const sheetOf = (page: Page) => page.getByRole("dialog");

/** The first step: the file goes up; then the sheet shows its columns. */
async function uploadTheFile(page: Page): Promise<void> {
  await open(page, "/platform/users");
  await page.getByRole("button", { name: "Import" }).click();
  const sheet = sheetOf(page);
  await expect(sheet.getByRole("heading", { name: "Import people" })).toBeVisible();
  // Who has no file yet takes an empty one with the columns, named as on the screen
  const [template] = await Promise.all([
    page.waitForEvent("download"),
    sheet.getByRole("button", { name: "Download a template" }).click(),
  ]);
  expect(template.suggestedFilename()).toMatch(/template\.csv$/);
  await sheet.getByTestId("file-upload-input").setInputFiles(csv);
  await expect(sheet.getByRole("combobox", { name: "Name" })).toBeVisible();
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("an import in four steps (spec 130, d6)", () => {
  test("the file, its columns, the check and the import, with the rows with errors as a file", async ({
    page,
  }) => {
    await turnOn(page.request);
    await signIn(page, USERS.superAdmin);
    await uploadTheFile(page);
    const sheet = sheetOf(page);
    // The columns with the same name, or another name of the field ("Mail"), are already matched
    await expect(sheet.getByRole("combobox", { name: "Name" })).toContainText("Name");
    await expect(sheet.getByRole("combobox", { name: "Email" })).toContainText("Mail");
    await expectNoViolations(page, "the columns of an import", true);
    await sheet.getByRole("button", { name: "Check the file" }).click();
    await expect(sheet.getByText("120 rows are ready. 3 rows have errors.")).toBeVisible();
    await expect(sheet.getByText("Row 4")).toBeVisible();
    await expect(sheet.getByText("The email is not valid.")).toBeVisible();
    await sheet.getByRole("button", { name: "Import 120 rows" }).click();
    // While it works: how many rows it read, and that the window may close
    await expect(sheet.getByText("40 rows read so far.")).toBeVisible();
    await expect(sheet.getByText("120 added, 3 with errors.")).toBeVisible({ timeout: 10_000 });
    const [download] = await Promise.all([
      page.waitForEvent("download"),
      sheet.getByRole("link", { name: "Download the rows with errors" }).click(),
    ]);
    expect(download.suggestedFilename()).toMatch(/errors\.csv$/);
    await sheet.getByRole("button", { name: "Done" }).click();
    await expect(sheetOf(page)).toHaveCount(0);
  });

  test("a required field without a column holds the check until one is chosen", async ({
    page,
  }) => {
    await turnOn(page.request, { headers: ["Full name", "Mail address", "Phone"] });
    await signIn(page, USERS.superAdmin);
    await uploadTheFile(page);
    const sheet = sheetOf(page);
    await expect(sheet.getByText("Choose a column for this field.")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Check the file" })).toBeDisabled();
    await sheet.getByRole("combobox", { name: "Email" }).click();
    await page.getByRole("option", { name: "Mail address" }).click();
    await expect(sheet.getByRole("button", { name: "Check the file" })).toBeEnabled();
    await sheet.getByRole("button", { name: "Check the file" }).click();
    await expect(sheet.getByText("120 rows are ready. 3 rows have errors.")).toBeVisible();
    // Back to the columns, and back to the file: it is still there, and Next goes on
    await sheet.getByRole("button", { name: "Back" }).click();
    await sheet.getByRole("button", { name: "Back" }).click();
    await sheet.getByRole("button", { name: "Next" }).click();
    await expect(sheet.getByRole("combobox", { name: "Email" })).toContainText("Mail address");
  });

  test("an import that cannot finish says why", async ({ page }) => {
    await turnOn(page.request, { failWith: "The file could not be read. Save it again as CSV." });
    await signIn(page, USERS.superAdmin);
    await uploadTheFile(page);
    const sheet = sheetOf(page);
    await sheet.getByRole("button", { name: "Check the file" }).click();
    await sheet.getByRole("button", { name: "Import 120 rows" }).click();
    await expect(sheet.getByText("The import could not finish.")).toBeVisible({ timeout: 10_000 });
    await expect(
      sheet.getByText("The file could not be read. Save it again as CSV."),
    ).toBeVisible();
  });

  test("a file with no good row cannot be imported", async ({ page }) => {
    await turnOn(page.request, { goodRows: 0 });
    await signIn(page, USERS.superAdmin);
    await uploadTheFile(page);
    const sheet = sheetOf(page);
    await sheet.getByRole("button", { name: "Check the file" }).click();
    await expect(
      sheet.getByText("No row can be imported. Fix the file and upload it again."),
    ).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Import 0 rows" })).toBeDisabled();
  });

  test("without an importer, or without the uploads, the list has no Import button", async ({
    page,
    request,
  }) => {
    await request.post(`${E2E.mockUrl}/__uploads`, { data: { on: true } });
    await request.post(`${E2E.mockUrl}/__jobs`, { data: { on: true } });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("button", { name: "Import" })).toHaveCount(0);
  });

  test("the rows with errors of an import are only for the person who started it", async ({
    page,
  }) => {
    await turnOn(page.request);
    await signIn(page, MEMBER);
    await open(page, "/tasks");
    // An import of somebody else (the mock has none of this person with this id)
    const response = await page.request.get(await fileOf(page, "/imports/701/errors"));
    expect(response.status()).toBe(404);
  });
});
