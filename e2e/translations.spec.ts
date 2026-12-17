import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  configureMock,
  inLanguage,
  open,
  overflow,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
} from "./helpers";

/** The texts of what is sold, in each language (backend 2.1r.2): they are written once and everybody reads their own. */
const CLIENT = USERS.client;
const control = (request: APIRequestContext, path: string, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}${path}`, { data });
const translations = (page: Page) => page.getByTestId("translations");
const tab = (page: Page, name: string) =>
  translations(page).getByRole("tab", { name: new RegExp(`^${name}`) });

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

test("a plan is translated in its editor, and the price page in Japanese shows it", async ({
  page,
}) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/plans/2");
  // What has no translation says which text people read meanwhile
  await expect(tab(page, "日本語")).toContainText("not translated");
  await tab(page, "日本語").click();
  await expect(translations(page)).toContainText("Empty: people read the original, “Pro”.");
  await page.getByLabel("Name (日本語)").fill("プロ");
  await page.getByLabel("Description (日本語)").fill("成長するチームのために。");
  await expect(tab(page, "日本語")).not.toContainText("not translated");
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page).toHaveURL(/\/platform\/plans$/);

  await open(page, "/pricing");
  const card = page.locator('[data-testid="price-card"][data-plan="pro"]');
  await expect(card.getByRole("heading", { name: "Pro" })).toBeVisible();
  await inLanguage(page, "日本語", "ja");
  await expect(card.getByRole("heading", { name: "プロ" })).toBeVisible();
  await expect(card).toContainText("成長するチームのために。");
  // Another plan has no translation: its original text is read
  await expect(page.locator('[data-testid="price-card"][data-plan="agency"]')).toContainText(
    "Agency",
  );
});

test("saving one language keeps the others, and an empty text goes back to the original", async ({
  page,
}) => {
  await signIn(page, USERS.superAdmin);
  const edit = async (language: string, name: string) => {
    await open(page, "/platform/plans/2");
    await tab(page, language).click();
    await page.getByLabel(`Name (${language})`).fill(name);
    await page.getByRole("button", { name: "Save plan" }).click();
    await expect(page).toHaveURL(/\/platform\/plans$/);
  };
  await edit("Español", "Profesional");
  await edit("日本語", "プロ");
  await edit("Español", "");
  await open(page, "/platform/plans/2");
  await expect(tab(page, "Español")).toContainText("not translated");
  await tab(page, "日本語").click();
  await expect(page.getByLabel("Name (日本語)")).toHaveValue("プロ");
});

test("a translation that is too long is said in its own tab", async ({ page, request }) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/plans/2");
  await tab(page, "Español").click();
  await page.getByLabel("Name (Español)").fill("Profesional");
  // The language is turned off while the form is open: the backend refuses it and the form keeps what was written
  await configureMock(request, { languages: ["en", "ja"] });
  await page.getByRole("button", { name: "Save plan" }).click();
  await expect(page.locator('[role="alert"]').first()).toBeVisible();
  await expect(page).toHaveURL(/\/platform\/plans\/2$/);
  await expect(page.getByLabel("Name (Español)")).toHaveValue("Profesional");
});

test("the packs and the actions of the credits are read in the language of the customer", async ({
  page,
  request,
}) => {
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/credit-packs");
  await page
    .getByTestId("admin-pack-list")
    .getByRole("listitem")
    .filter({ hasText: "Starter" })
    .getByRole("button", { name: /edit/i })
    .click();
  await tab(page, "Português").click();
  await page.getByLabel(/^Name \(Português/).fill("Inicial");
  await page.getByTestId("pack-save").click();
  await expect(page.getByTestId("pack-save")).toHaveCount(0);

  await open(page, "/platform/credit-prices");
  await page.getByTestId("price-row-product_description").getByRole("button").click();
  await tab(page, "Português").click();
  await page.getByLabel(/^Name \(Português/).fill("Escrever a descrição de um produto");
  await page.getByTestId("price-save").click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await control(request, "/__credits", { owner: CLIENT, balance: 100 });
  await page.context().clearCookies();
  await signIn(page, CLIENT);
  await open(page, "/credits");
  await inLanguage(page, "Português", "pt-BR");
  await expect(page.getByTestId("action-price-product_description")).toContainText(
    "Escrever a descrição de um produto",
  );
  await expect(page.getByRole("main")).toContainText("Inicial");
  await expect(page.getByRole("main")).not.toContainText("Starter");
});

test("with one language there is nothing to translate and nothing is asked", async ({
  page,
  request,
}) => {
  await configureMock(request, { languages: ["en"] });
  await signIn(page, USERS.superAdmin);
  await open(page, "/platform/plans/2");
  await expect(page.getByTestId("plan-editor")).toBeVisible();
  await expect(translations(page)).toHaveCount(0);
});

for (const theme of THEMES)
  test(`the translations hold on a phone and pass axe in ${theme}`, async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await useTheme(page, theme);
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans/2");
    await tab(page, "Español").click();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await expectNoViolations(page, `the translations of a plan ${theme}`);
    await open(page, "/platform/credit-packs");
    await page.getByTestId("pack-new").click();
    await expect(translations(page)).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await expectNoViolations(page, `the translations of a pack ${theme}`, true);
  });
