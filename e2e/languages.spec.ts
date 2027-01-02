import { expect, test, type Page } from "@playwright/test";
import {
  configureMock,
  emailTokens,
  mockCalls,
  open,
  openAccountMenu,
  openLanguages,
  resetMock,
  signIn,
  OWN_NAME,
  USERS,
  visible,
} from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";
import { LANGUAGES, MAIN_LANGUAGE, needsLanguages, phrase } from "./project";

/** The five languages: which one a person sees, how they change it and what the backend is told. */
test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

/** The languages a menu offers, in order. */
async function offered(page: Page, button: string): Promise<string[]> {
  await visible(page, "button", button).click();
  const names = await page.getByRole("menuitemradio").allTextContents();
  await page.keyboard.press("Escape");
  return names;
}

test.describe("a browser in Japanese", () => {
  test.use({ locale: "ja-JP" });

  test("sees the public pages in Japanese, with the names of the languages in their own language", async ({
    page,
  }) => {
    needsLanguages("ja");
    await open(page, "/sign-in");
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.getByRole("heading", { name: "おかえりなさい" })).toBeVisible();
    await expect(page.getByRole("button", { name: "ログイン", exact: true })).toBeVisible();
    expect(await offered(page, "言語")).toEqual(LANGUAGES.map((code) => OWN_NAME[code]));
    await page.goto("/pricing");
    await expect(page.getByRole("heading", { level: 1, name: "プランと料金" })).toBeVisible();
    await expect(page).toHaveTitle(/プランと料金/);
  });
});

test.describe("a browser in Simplified Chinese", () => {
  test.use({ locale: "zh-CN" });

  test("signs up with the language of the page, so the emails come in it", async ({
    page,
    request,
  }) => {
    needsLanguages("zh-CN");
    await open(page, "/register");
    await expect(page.locator("html")).toHaveAttribute("lang", "zh-CN");
    await page.getByLabel("名字", { exact: true }).fill("Wei");
    await page.getByLabel("姓氏", { exact: true }).fill("Zhang");
    await page.getByLabel("邮箱", { exact: true }).fill("wei@example.com");
    await page.getByLabel("密码", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "注册", exact: true }).click();
    await expect(page.getByRole("heading", { name: "请查看你的邮箱" })).toBeVisible();
    expect((await emailTokens(request)).registerLanguage).toBe("zh-CN");
  });
});

test.describe("a browser in Traditional Chinese", () => {
  // Not with `extraHTTPHeaders`: the language of the browser wins over that header, and the page would be asked in English
  test.use({ locale: "zh-TW" });

  test("sees the default language: Simplified Chinese is never guessed for it", async ({
    page,
  }) => {
    const answer = await page.goto("/sign-in");
    expect(await answer?.request().headerValue("accept-language")).toMatch(/^zh-TW/);
    await expect(page.locator("html")).toHaveAttribute("lang", MAIN_LANGUAGE);
    await expect(
      page.getByRole("heading", { name: phrase("common", "auth.signIn.title", MAIN_LANGUAGE) }),
    ).toBeVisible();
  });
});

test("the language of Preferences applies at once and follows the person to the next sign-in", async ({
  page,
}) => {
  needsLanguages("pt-BR");
  await signIn(page, USERS.client);
  await open(page, "/account/preferences");
  await page.getByRole("combobox", { name: "Language" }).click();
  await page.getByRole("option", { name: "Português (Brasil)" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("combobox", { name: "Idioma" })).toHaveText("Português (Brasil)");

  // Another device: no cookies, a browser in English. The page before the sign-in is in the language of the browser
  await page.context().clearCookies();
  await signIn(page, USERS.client);
  await expect(page.locator("html")).toHaveAttribute("lang", "pt-BR");
  await expect(page.getByRole("heading", { name: /^Olá, / })).toBeVisible();
});

test("an invitation goes in the language of who invites: the invited person may have no account", async ({
  page,
  request,
}) => {
  needsLanguages("ja");
  await signIn(page, USERS.owner);
  // Signed in, the language is in the account menu (LAYOUT.TOPBAR.LANGUAGE is off by default)
  await openLanguages(page, "Language: English");
  await page.getByRole("menuitemradio", { name: "日本語" }).click();
  await expect(page.locator("html")).toHaveAttribute("lang", "ja");
  await open(page, "/org/invitations");
  await page.getByLabel("メールアドレス", { exact: true }).fill("yui@example.com");
  await page.getByRole("button", { name: "招待を送信" }).click();
  await expect
    .poll(async () =>
      (await mockCalls(request))
        .filter((call) => call.path === "/organization_invitation/add")
        .map((call) => call.language),
    )
    .toEqual(["ja"]);
});

test("the picker offers only the languages the backend also speaks, and none when there is one", async ({
  page,
  request,
}) => {
  needsLanguages("pt-BR");
  const both: string[] = ["en", "pt-BR"];
  await configureMock(request, { languages: both });
  await open(page, "/sign-in");
  expect(await offered(page, "Language")).toEqual(
    LANGUAGES.filter((code) => both.includes(code)).map((code) => OWN_NAME[code]),
  );

  await configureMock(request, { languages: ["en"] });
  await open(page, "/sign-in");
  await expect(page.getByRole("heading", { name: "Welcome back" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Language/ })).toHaveCount(0);
  await signIn(page, USERS.client);
  await expect(page.getByRole("button", { name: /^Language/ })).toHaveCount(0);
  await open(page, "/account/preferences");
  await expect(page.getByRole("combobox", { name: "Theme" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "Language" })).toHaveCount(0);
});

test("the top bar holds the company, the credits, the notifications and the account; the rest lives in the menus", async ({
  page,
}) => {
  await signIn(page, USERS.owner);
  // LAYOUT.TOPBAR is off by default: no search, theme or language buttons in the bar
  await expect(visible(page, "button", "Search or run a command")).toHaveCount(0);
  await expect(visible(page, "button", "Theme")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /^Language/ })).toHaveCount(0);
  // The search at the top of the menu opens the same palette as Ctrl+K
  await page.getByTestId("menu-search").and(page.locator(":visible")).click();
  await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
  await page.keyboard.press("Escape");
  // The theme, from the account menu, changes the page at once
  await openAccountMenu(page);
  await page.getByTestId("menu-theme").click();
  await page.getByRole("menuitemradio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
});
