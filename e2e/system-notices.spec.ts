import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, inLanguage, open, overflow, resetMock, signIn, useTheme } from "./helpers";

/**
 * The notices the platform sends by itself ("Your plan is active"): the owner writes their own text with the data of the
 * notice, sees how it reads and can go back to the original (backend 2.1r.2). `100` is the version in English.
 */
const ACTIVATED = "/platform/notification/100";
const FIXED = "/platform/notification/105";

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await request.post(`${E2E.mockUrl}/__notices`, { data: {} });
  await page.setViewportSize({ width: 1366, height: 900 });
});

const tab = (page: Page, name: string) => page.getByRole("tab", { name: new RegExp(`^${name}`) });
const subject = (page: Page) => page.getByLabel("Subject", { exact: true });
const save = (page: Page) => page.getByRole("button", { name: "Save this version" });

test("the owner writes their own text, sees how it reads and goes back to the original", async ({
  page,
}) => {
  await signIn(page, USERS.superAdmin);
  await open(page, ACTIVATED);
  // It is named by what it says, not by its code
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your Pro plan is active");
  await expect(page.getByTestId("notice-form")).toContainText("People get the original text.");
  await expect(page.getByTestId("notice-customized")).toHaveCount(0);

  // A press adds the data where the person was writing, and the sample reads it at once
  await subject(page).fill("Welcome to ");
  await page.getByRole("button", { name: "Add {plan}" }).click();
  await expect(subject(page)).toHaveValue("Welcome to {plan}");
  await expect(page.getByTestId("notice-sample")).toContainText("Welcome to Pro");
  await save(page).click();
  await expect(page.getByText("Version saved: English", { exact: true })).toBeVisible();
  await expect(page.getByTestId("notice-customized")).toHaveText("Text changed by you");
  // The other languages keep their original
  await tab(page, "Español").click();
  await expect(page.getByTestId("notice-customized")).toHaveCount(0);
  await tab(page, "English").click();

  await page.getByRole("button", { name: "Back to the original text" }).click();
  const dialog = page.getByRole("dialog", { name: "Go back to the original text? (English)" });
  await expect(dialog).toContainText("Your text in this language is lost.");
  await dialog.getByRole("button", { name: "Use the original text" }).click();
  await expect(page.getByTestId("notice-customized")).toHaveCount(0);
  await expect(page.getByTestId("notice-sample")).toContainText("Your Pro plan is active");
});

test("a piece of data the notice does not have is refused next to its field", async ({ page }) => {
  await signIn(page, USERS.superAdmin);
  await open(page, ACTIVATED);
  await subject(page).fill("Hello {customer}");
  await save(page).click();
  await expect(
    page.getByText("This notice has no {customer}. Use only the data in the list."),
  ).toBeVisible();
  await expect(subject(page)).toHaveAttribute("aria-invalid", "true");
});

test("a notice whose text comes from the code has no form and says why", async ({ page }) => {
  await signIn(page, USERS.superAdmin);
  await open(page, FIXED);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Your order is on its way");
  await expect(page.getByTestId("notice-fixed")).toContainText(
    "comes from the code of your project",
  );
  await expect(page.getByRole("textbox")).toHaveCount(0);
  await expect(save(page)).toHaveCount(0);
  // What the platform sends by itself is never deleted
  await expect(page.getByRole("button", { name: /^Delete/ })).toHaveCount(0);
});

test("reads in Spanish on a phone", async ({ page }) => {
  await signIn(page, USERS.superAdmin);
  await inLanguage(page, "Español", "es");
  await page.setViewportSize({ width: 390, height: 844 });
  await open(page, ACTIVATED);
  await tab(page, "Español").click();
  await expect(page.getByTestId("notice-form")).toContainText("La gente recibe el texto original");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

for (const theme of THEMES)
  test(`both kinds of notice pass axe in ${theme}`, async ({ page }) => {
    await useTheme(page, theme);
    await signIn(page, USERS.superAdmin);
    for (const path of [ACTIVATED, FIXED]) {
      await open(page, path);
      await expectNoViolations(page, `${path} ${theme}`);
    }
  });
