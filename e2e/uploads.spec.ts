import { expect, test, type APIRequestContext, type Page, type Route } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, resetMock, signIn, visible } from "./helpers";

/*
  Phase 4 (spec 130, d5): the uploads. There is no "Files" page for the people: a tray in a corner shows each file while
  it goes up (progress, Pause, Resume, Cancel) and closes by itself. The super admin sees the storage of the platform.
  `/__uploads`, `/__jobs` and `/__imports` of the mock turn the uploads, the queue and the importer of people on.
*/

const MEMBER = "mia.member@example.com";

interface UploadsKept {
  changes: { id: string; action: string; by: string }[];
}
const uploadsMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__uploads`, { data })).json() as Promise<UploadsKept>;

async function turnOn(request: APIRequestContext): Promise<void> {
  await uploadsMock(request, { on: true });
  await request.post(`${E2E.mockUrl}/__jobs`, { data: { on: true } });
  await request.post(`${E2E.mockUrl}/__imports`, { data: { on: true } });
}

const csv = (rows = 3) => ({
  name: "people.csv",
  mimeType: "text/csv",
  buffer: Buffer.from(
    [
      "Name,Mail,Phone",
      ...Array.from({ length: rows }, (_, i) => `P ${String(i)},p${String(i)}@example.com,`),
    ].join("\n"),
  ),
});

const trayOf = (page: Page) => page.getByRole("region", { name: "Uploads" });

/** Opens the import of people and drops [file] in it: the upload starts in the tray. */
async function startUpload(page: Page, file = csv()): Promise<void> {
  await open(page, "/platform/users");
  await page.getByRole("button", { name: "Import" }).click();
  await page.getByRole("dialog").getByTestId("file-upload-input").setInputFiles(file);
}

/** Holds every part of an upload on its way to the server until [release] is called. */
function holdParts(page: Page): { release: () => Promise<void> } {
  const held: Route[] = [];
  let letGo = false;
  void page.route(/\/uploads\/files\/[a-f0-9]{32}$/, async (route) => {
    if (letGo) await route.continue();
    else held.push(route);
  });
  return {
    release: async () => {
      letGo = true;
      // The parts held were stopped by the browser (pause, cancel): nothing is left to send
      for (const route of held.splice(0)) await route.abort().catch(() => undefined);
    },
  };
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the uploads (spec 130, d5)", () => {
  test("with the uploads off nothing shows: no tray, no import, no Files", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/users");
    await expect(page.getByRole("button", { name: "Import" })).toHaveCount(0);
    await expect(trayOf(page)).toHaveCount(0);
    await expect(visible(page, "link", "Files")).toHaveCount(0);
    expect((await page.goto("/platform/files"))?.status()).toBe(404);
  });

  test("a file goes up in the tray, and the tray closes by itself when it is done", async ({
    page,
    request,
  }) => {
    await turnOn(request);
    await signIn(page, USERS.superAdmin);
    await startUpload(page);
    // The sheet shows the file; once it is up, the sheet goes on to its columns
    await expect(page.getByRole("dialog").getByRole("combobox", { name: "Email" })).toBeVisible();
    await page.keyboard.press("Escape");
    // Nothing is left to upload: the tray says so and goes away
    await expect(trayOf(page)).toHaveCount(0, { timeout: 10_000 });
  });

  test("an upload pauses and goes on from where it stopped", async ({ page, request }) => {
    await turnOn(request);
    await signIn(page, USERS.superAdmin);
    const parts = holdParts(page);
    await startUpload(page);
    // The window closes; the upload goes on in the corner
    await page.keyboard.press("Escape");
    const tray = trayOf(page);
    await expect(tray.getByText("people.csv")).toBeVisible();
    await expect(tray.getByRole("progressbar", { name: "Upload of people.csv" })).toBeVisible();
    await tray.getByRole("button", { name: "Pause" }).click();
    await expect(tray.getByText("Paused. It continues where it stopped.")).toBeVisible();
    await expectNoViolations(page, "the tray of the uploads");
    await parts.release();
    await tray.getByRole("button", { name: "Resume" }).click();
    await expect(trayOf(page)).toHaveCount(0, { timeout: 10_000 });
    const { changes } = await uploadsMock(request, { read: true });
    expect(changes.map((change) => change.action)).toEqual(["pause", "resume"]);
  });

  test("cancel asks first, then the upload is gone", async ({ page, request }) => {
    await turnOn(request);
    await signIn(page, USERS.superAdmin);
    const parts = holdParts(page);
    await startUpload(page);
    await page.keyboard.press("Escape");
    const tray = trayOf(page);
    await tray.getByRole("button", { name: "Cancel" }).click();
    const confirm = page.getByRole("dialog", { name: "Cancel this upload?" });
    await expect(confirm.getByText("Cancel this upload?")).toBeVisible();
    await confirm.getByRole("button", { name: "Keep uploading" }).click();
    await expect(tray.getByText("people.csv")).toBeVisible();
    await tray.getByRole("button", { name: "Cancel" }).click();
    await page
      .getByRole("dialog", { name: "Cancel this upload?" })
      .getByRole("button", { name: "Cancel upload" })
      .click();
    await expect(trayOf(page)).toHaveCount(0);
    await parts.release();
    const { changes } = await uploadsMock(request, { read: true });
    expect(changes.map((change) => change.action)).toEqual(["cancel"]);
  });

  test("a file bigger than the plan allows says so in the sheet", async ({ page, request }) => {
    await turnOn(request);
    await uploadsMock(request, { maxFileBytes: 10 });
    await signIn(page, USERS.superAdmin);
    await startUpload(page);
    await expect(
      page
        .getByRole("dialog")
        .getByText("This file is bigger than your plan allows. Choose a smaller file."),
    ).toBeVisible();
  });
});

test.describe("the files of the platform (super admin)", () => {
  test("the super admin sees the space in use, who uses the most, and the limits", async ({
    page,
    request,
  }) => {
    await turnOn(request);
    await signIn(page, USERS.superAdmin);
    await expect(visible(page, "link", "Files", true)).toBeVisible();
    await open(page, "/platform/files");
    await expect(page.getByRole("heading", { level: 1, name: "Files" })).toBeVisible();
    await expect(page.getByText("Space in use")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Who uses the most" })).toBeVisible();
    await expect(page.getByText("Acme Inc.")).toBeVisible();
    // The super admin of the mock works in a SaaS without companies: an owner without a name is a person
    await expect(page.getByText("A person without a name")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Limits" })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Largest file per plan" })).toBeVisible();
    await expect(page.getByText("Free")).toBeVisible();
    await expectNoViolations(page, "the files of the platform");
  });

  test("a member of a company has no Files and no access", async ({ page, request }) => {
    await turnOn(request);
    await signIn(page, MEMBER);
    await expect(visible(page, "link", "Files")).toHaveCount(0);
    await open(page, "/platform/files");
    await expect(page.getByText("You don't have access")).toBeVisible();
  });
});
