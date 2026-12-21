import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, inLanguage, open, overflow, resetMock, signIn, useTheme } from "./helpers";

/** The editor of a notification with one tab per active language (backend 2.1s). */
test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await page.setViewportSize({ width: 1366, height: 900 });
});

const tab = (page: Page, name: string) => page.getByRole("tab", { name: new RegExp(`^${name}`) });

/** Writes the Spanish version of `notice_02` from its tab. */
async function writeSpanish(page: Page) {
  await open(page, "/platform/notification/2");
  await tab(page, "Español").click();
  await page.getByRole("button", { name: "Write this version" }).click();
  await page.getByLabel("Subject", { exact: true }).fill("Asunto 2");
  await page.getByRole("button", { name: "Save this version" }).click();
  await expect(page.getByText("Version saved: Español", { exact: true })).toBeVisible();
}

test("a tab without a version says what people get, and starts from the default one", async ({
  page,
}) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/notification/2");
  // Titled with its subject: the name in the code is for who programs it
  await expect(page.getByRole("heading", { name: "Subject 2", level: 1 })).toBeVisible();
  await expect(page.getByRole("tab")).toHaveCount(5);
  await expect(tab(page, "English")).toHaveAttribute("aria-selected", "true");
  await expect(tab(page, "日本語")).toContainText("not translated");
  await tab(page, "Español").click();
  await expect(page.getByTestId("version-missing")).toContainText(
    "Not translated: people who use this language get the version in English.",
  );
  await page.getByRole("button", { name: "Write this version" }).click();
  await expect(page.getByLabel("Subject", { exact: true })).toHaveValue("Subject 2");
  await expect(page.getByLabel("Email message", { exact: true })).toHaveValue("Message 2");
  await page.getByLabel("Subject", { exact: true }).fill("Asunto 2");
  // Another tab keeps what was written
  await tab(page, "English").click();
  await expect(tab(page, "Español")).toContainText("not saved");
  await tab(page, "Español").click();
  await page.getByRole("button", { name: "Save this version" }).click();
  await expect(page.getByText("Version saved: Español", { exact: true })).toBeVisible();
  await expect(tab(page, "Español")).toHaveText("Español");

  // The list has one row per notification, in the language of who looks: the new version adds no row
  await open(page, "/platform/notification");
  await expect(page.getByText("Showing 1 to 12 of 12")).toBeVisible();
  await expect(page.getByRole("row", { name: /^Subject 2 / })).toBeVisible();
  await expect(page.getByRole("row", { name: /^Asunto 2 / })).toHaveCount(0);
});

test("the test sends the version of the open tab, once it is saved", async ({ page, request }) => {
  await signIn(page, USERS.superAdmin);
  await writeSpanish(page);
  const send = page.getByRole("button", { name: "Send me a test" });
  await page.getByLabel("Subject", { exact: true }).fill("Asunto 2b");
  await expect(send).toBeDisabled();
  await expect(page.getByText("Save first: the test sends what is saved.")).toBeVisible();
  await page.getByRole("button", { name: "Save this version" }).click();
  await expect(send).toBeEnabled();
  const answer = page.waitForResponse((response) => response.request().method() === "POST");
  await send.click();
  await answer;
  await expect(page.getByText("Sent by the app", { exact: true })).toBeVisible();
  const calls = (await (await request.get(`${E2E.mockUrl}/__calls`)).json()) as { path: string }[];
  expect(calls.filter((call) => call.path === "/Notification/send_test")).toHaveLength(1);
});

test("what is the same in every language is shown once and changes in all the versions", async ({
  page,
}) => {
  await signIn(page, USERS.superAdmin);
  await writeSpanish(page);
  const shared = page.getByTestId("template-settings");
  await expect(shared).toContainText("It is the same in every language.");
  await shared.getByRole("combobox", { name: "What it is about" }).click();
  await expect(page.getByRole("option")).toHaveText([
    "General",
    "Account and company",
    "Security",
    "Payments and plans",
  ]);
  await page.getByRole("option", { name: "Security" }).click();
  await shared.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved in all the versions", { exact: true })).toBeVisible();
  // The version in Spanish is the row 13 of the mock: it has the new type too
  for (const id of ["2", "13"]) {
    await open(page, `/platform/notification/${id}/edit`);
    await expect(shared.getByRole("combobox", { name: "What it is about" })).toContainText(
      "Security",
    );
  }
});

test("deleting a version deletes only it, and the last one the notification", async ({ page }) => {
  await signIn(page, USERS.superAdmin);
  await writeSpanish(page);
  await tab(page, "English").click();
  await page.getByRole("button", { name: "Delete this version" }).click();
  const one = page.getByRole("dialog", { name: "Delete this version? (English)" });
  await expect(one).toContainText("People who use it will get the version in Español.");
  await one.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/platform\/notification\/13\/edit$/);
  await expect(tab(page, "English")).toContainText("not translated");
  await tab(page, "Español").click();
  await expect(page.getByLabel("Subject", { exact: true })).toHaveValue("Asunto 2");

  await page.getByRole("button", { name: "Delete this version" }).click();
  const last = page.getByRole("dialog", { name: "Delete the whole notification?" });
  await expect(last).toContainText("This is its only version");
  await last.getByRole("button", { name: "Delete" }).click();
  await expect(page).toHaveURL(/\/platform\/notification$/);
  await expect(page.getByText("Showing 1 to 11 of 11")).toBeVisible();
});

test("a refusal is said clearly: a version that someone else wrote meanwhile", async ({
  page,
  request,
}) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/notification/2");
  await tab(page, "Español").click();
  await page.getByRole("button", { name: "Write this version" }).click();
  await request.post(`${E2E.mockUrl}/__template`, {
    data: { code: "notice_02", language: "es", subject: "Otro", email_message: "Otro" },
  });
  await page.getByRole("button", { name: "Save this version" }).click();
  await expect(
    page.getByText("There is already a notification with this code in that language."),
  ).toBeVisible();
});

test("the names of the languages and the texts fit in Japanese, at 1366 and on a phone", async ({
  page,
}) => {
  await signIn(page, USERS.superAdmin);
  await inLanguage(page, "日本語", "ja");
  for (const width of [1366, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await open(page, "/platform/notification/2");
    await tab(page, "English").click();
    await expect(page.getByRole("button", { name: "このバージョンを保存" })).toBeVisible();
    expect(await overflow(page), `${String(width)} px`).toBeLessThanOrEqual(0);
    await tab(page, "Español").click();
    await expect(page.getByTestId("version-missing")).toContainText("未翻訳");
  }
});

for (const theme of THEMES) {
  test(`the tabs, a missing version and the dialog pass axe in ${theme}`, async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/notification/2");
    await useTheme(page, theme);
    // The rare options are folded: open every fold before the check
    for (const fold of await page.locator("summary", { hasText: "More options" }).all())
      await fold.click();
    await expectNoViolations(page, `template editor ${theme}`);
    await tab(page, "Español").click();
    await expectNoViolations(page, `missing version ${theme}`);
    await tab(page, "English").click();
    await page.getByRole("button", { name: "Delete this version" }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await expectNoViolations(page, `delete version ${theme}`, true);
  });
}
