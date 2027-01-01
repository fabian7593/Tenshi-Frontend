import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, open, overflow, resetMock, signIn } from "./helpers";
import { LANGUAGES, hasOwnLanding, needsLanguages } from "./project";
import { widthOfLongestWord } from "../src/features/landing/title-width";

/**
 * The landing of a SaaS (specs/150-landing.md) and its contacts. The kind is part of the build, and it is off by default:
 * the usual run checks that nothing changed and the screen of the contacts. The page itself needs a build with it:
 * `TENSHI_FRONTEND__LANDING__ENABLED=true TENSHI_FRONTEND__LANDING__TYPE=demo npm run e2e -- e2e/landing.spec.ts`.
 */
const TYPE =
  process.env.TENSHI_FRONTEND__LANDING__ENABLED === "true"
    ? (process.env.TENSHI_FRONTEND__LANDING__TYPE ?? "self-service")
    : null;
const WIDTHS = [360, 390, 768, 1440, 1920] as const;

interface Kept {
  received: Record<string, unknown>[];
  leads: { id: number; email: string; status: string; notes: string | null }[];
}
/** Turns the module `leads` of the mock on, and says what it keeps. */
const leadsMock = async (request: APIRequestContext, data: Record<string, unknown> = {}) =>
  (await request.post(`${E2E.mockUrl}/__leads`, { data })).json() as Promise<Kept>;

/**
 * Text of the same color as what is behind it. axe does not call it a violation (it may be hidden on purpose) but leaves it
 * undecided, and here, where the page is painted with the color of the brand, it is how a button disappears.
 */
async function expectNoInvisibleText(page: Page, label: string): Promise<void> {
  const { incomplete } = await new AxeBuilder({ page }).withRules(["color-contrast"]).analyze();
  const invisible = incomplete
    .flatMap((rule) => rule.nodes)
    .filter((node) => node.any.some((check) => /\b1:1\b/.test(check.message)))
    .map((node) => node.target.join(" "));
  expect(invisible, `invisible text on ${label}`).toEqual([]);
}

/** The words of the titles that are cut in two, one part on each line. With `title`, all of them say that instead. */
const cutWords = (page: Page, title?: { text: string; wide: number }) =>
  page.evaluate(async (instead) => {
    await document.fonts.ready;
    return [...document.querySelectorAll<HTMLElement>(".lp-h1, .lp-h2")].flatMap((heading) => {
      if (instead !== undefined) {
        heading.textContent = instead.text;
        heading.style.setProperty("--lp-wide", String(instead.wide));
      }
      const text = heading.firstChild;
      return [...(text?.textContent ?? "").matchAll(/\S+/g)]
        .filter(({ 0: word, index }) => {
          const range = document.createRange();
          range.setStart(text as Node, index);
          range.setEnd(text as Node, index + word.length);
          return new Set([...range.getClientRects()].map((part) => Math.round(part.top))).size > 1;
        })
        .map(({ 0: word }) => word);
    });
  }, title);

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("without a landing", () => {
  test.skip(TYPE !== null, "this build has one");

  test("the address of the app goes to the sign-in, and there is no address per language", async ({
    page,
  }) => {
    // `/es` is an address like any other that does not exist: without a session it asks for one, in the same language
    for (const address of ["/", "/es"]) {
      await page.goto(address);
      await expect(page).toHaveURL(/\/sign-in/);
      await expect(page.locator("html")).toHaveAttribute("lang", "en");
    }
    await signIn(page, USERS.client);
    expect((await page.goto("/es"))?.status()).toBe(404);
  });
});

test.describe("the landing", () => {
  test.skip(TYPE === null, "it needs a build with LANDING.ENABLED");

  test.beforeEach(async ({ request }) => {
    await leadsMock(request, { on: true });
  });

  for (const colorScheme of ["light", "dark"] as const)
    test(`reads well for everybody, ${colorScheme}`, async ({ page }) => {
      test.slow();
      await page.emulateMedia({ colorScheme, reducedMotion: "reduce" });
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto("/en");
        expect(await overflow(page), `${String(width)} px`).toBeLessThanOrEqual(0);
        await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
        await expectNoViolations(page, `landing ${String(width)} ${colorScheme}`);
        await expectNoInvisibleText(page, `landing ${String(width)} ${colorScheme}`);
      }
    });

  test("no title has a word cut in two, not even a long one", async ({ page }) => {
    test.slow();
    const text = "Responsabilidades administrativas";
    for (const width of [360, 768, 1024, 1280, 1440, 1920, 2560]) {
      await page.setViewportSize({ width, height: 900 });
      // Japanese and Chinese end a line anywhere
      for (const address of LANGUAGES.filter((code) => code !== "ja" && code !== "zh-CN").map(
        (code) => `/${code}`,
      )) {
        await page.goto(address);
        expect(await cutWords(page), `${address} at ${String(width)} px`).toEqual([]);
      }
      const long = await cutWords(page, { text, wide: widthOfLongestWord(text) });
      expect(long, `a long word at ${String(width)} px`).toEqual([]);
      expect(await overflow(page), `a long word at ${String(width)} px`).toBeLessThanOrEqual(0);
    }
  });

  test("has an address per language, and keeps the one of the visitor", async ({ page }) => {
    needsLanguages("es");
    await page.goto("/es");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await page.goto("/");
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    for (const code of LANGUAGES)
      await expect(page.locator(`link[rel="alternate"][hreflang="${code}"]`)).toHaveCount(1);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute(
      "content",
      hasOwnLanding("es") ? "index, follow" : /noindex/,
    );
  });

  test("goes to the app with a session", async ({ page }) => {
    await signIn(page, USERS.client);
    await page.goto("/");
    await expect(page.locator(".lp")).toHaveCount(0);
  });

  test("the menu of a phone takes to the sections and to the account", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/en");
    const menu = page.getByRole("banner").getByRole("group");
    await menu.locator("summary").click();
    await menu.getByRole("link", { name: "Sign in" }).click();
    await expect(page).toHaveURL(/\/sign-in/);
    await expect(page.getByLabel("Password", { exact: true })).toBeVisible();
  });

  test("the form says thank you, and what was typed arrives", async ({ page, request }) => {
    test.skip(TYPE !== "demo" && TYPE !== "waitlist", "this kind has no form");
    await page.goto("/es");
    const form = page.locator("form.lp-form");
    await form.locator('button[type="submit"]').click();
    await expect(form.locator('[name="email"]')).toHaveAttribute("aria-invalid", "true");
    await form.locator('[name="email"]').fill("nora@clinic.example");
    if (TYPE === "demo") await form.locator('[name="name"]').fill("Nora");
    await form.locator('button[type="submit"]').click();
    await expect(page.getByRole("status")).toContainText("nora@clinic.example");
    const { received } = await leadsMock(request);
    expect(received).toEqual([
      expect.objectContaining({ kind: TYPE, email: "nora@clinic.example", language: "es" }),
    ]);
  });

  test("a backend that does not answer does not take the form away, and what was typed stays", async ({
    page,
    request,
  }) => {
    test.skip(TYPE !== "demo" && TYPE !== "waitlist", "this kind has no form");
    await leadsMock(request, { silent: true, answer: 503 });
    await page.goto("/en");
    const form = page.locator("form.lp-form");
    await form.locator('[name="email"]').fill("nora@clinic.example");
    if (TYPE === "demo") await form.locator('[name="name"]').fill("Nora");
    await form.locator('button[type="submit"]').click();
    await expect(form.getByRole("alert")).toBeVisible();
    await expect(form.locator('[name="email"]')).toHaveValue("nora@clinic.example");
  });

  test("without the module of the contacts there is no form: the button creates an account", async ({
    page,
    request,
  }) => {
    await leadsMock(request, { on: false });
    await page.goto("/en");
    await expect(page.locator("form.lp-form")).toHaveCount(0);
    await expect(page.locator("main a[href='/register']").first()).toBeVisible();
  });
});

test.describe("Platform › Contacts", () => {
  const row = (page: Page, name: string) => page.getByRole("row", { name: new RegExp(name) });

  test("does not exist while the module is off", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    expect((await page.goto("/platform/leads"))?.status()).toBe(404);
  });

  test("is searched, followed and deleted", async ({ page, request }) => {
    await leadsMock(request, { on: true });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/leads");
    await expectNoViolations(page, "contacts");
    await page.getByRole("searchbox").fill("bakery");
    await expect(row(page, "Leo Martins")).toHaveCount(0);
    const maria = row(page, "Maria Rojas")
      .getByRole("button", { name: /Maria Rojas/ })
      .first();
    await maria.click();
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("Can we see the calendar?");
    await expectNoViolations(page, "one contact", true);
    // With the keyboard: Escape closes it, and the focus is where it was
    await page.keyboard.press("Escape");
    await expect(sheet).toHaveCount(0);
    await expect(maria).toBeFocused();
    await page.keyboard.press("Enter");
    await sheet.getByRole("textbox", { name: "Notes" }).fill("Call on Thursday");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect
      .poll(async () => (await leadsMock(request)).leads.find((lead) => lead.id === 1)?.notes)
      .toBe("Call on Thursday");
    await expect(sheet).toHaveCount(0);
    // It asks first, and says that it cannot be undone
    await row(page, "Maria Rojas")
      .getByRole("button", { name: /Maria Rojas/ })
      .last()
      .click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const question = page.getByRole("dialog", { name: "Delete Maria Rojas?" });
    await expect(question).toContainText("This cannot be undone");
    expect((await leadsMock(request)).leads).toHaveLength(3);
    await question.getByRole("button", { name: "Delete" }).click();
    await expect
      .poll(async () => (await leadsMock(request)).leads.map((lead) => lead.id))
      .toEqual([2, 3]);
  });
});
