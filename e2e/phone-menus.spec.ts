import { expect, test, type Locator, type Page } from "@playwright/test";
import { E2E } from "./env";
import {
  USERS,
  mockCalls,
  open,
  openAccountMenu,
  overflow,
  refreshPrices,
  resetMock,
  signIn,
} from "./helpers";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

/** The item is whole inside the screen: a finger reaches all of it. */
async function expectOnScreen(page: Page, item: Locator): Promise<void> {
  await item.scrollIntoViewIfNeeded();
  const box = await item.boundingBox();
  const screen = page.viewportSize();
  if (box === null || screen === null) throw new Error("not on the screen");
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(screen.width);
  expect(box.y + box.height).toBeLessThanOrEqual(screen.height);
}

for (const width of [375, 390]) {
  test.describe(`a phone of ${width} px, with a finger`, () => {
    test.use({ viewport: { width, height: 667 }, hasTouch: true });

    test("the theme and the language are chosen inside the account menu, and nobody signs out", async ({
      page,
      request,
    }) => {
      await signIn(page, USERS.client);
      await openAccountMenu(page);
      const theme = page.getByTestId("menu-theme");
      await theme.tap();
      await expect(theme).toHaveAttribute("aria-expanded", "true");
      for (const name of ["System", "Light", "Dark"])
        await expectOnScreen(page, page.getByRole("menuitemradio", { name }));
      await page.getByRole("menuitemradio", { name: "Dark" }).tap();
      await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");

      if (!(await page.getByTestId("menu-language").isVisible())) await openAccountMenu(page);
      await page.getByTestId("menu-language").tap();
      for (const option of await page.getByRole("menuitemradio").all())
        await expectOnScreen(page, option);
      // Signing out is still in the menu, and it can be reached
      await expectOnScreen(page, page.getByRole("menuitem", { name: "Sign out", exact: true }));
      await page.getByRole("menuitemradio", { name: "Español" }).tap();
      await expect(page.locator("html")).toHaveAttribute("lang", "es");

      await expect(page).not.toHaveURL(/\/sign-in/);
      const calls = await mockCalls(request);
      expect(calls.filter((call) => call.path.startsWith("/auth/logout"))).toEqual([]);
      expect(
        calls.filter((call) => call.path === "/me/preferences" && call.method === "PUT"),
      ).toHaveLength(2);
      expect(await overflow(page)).toBe(0);
    });

    test("the page to pay fits, also with the test cards", async ({ page, request }) => {
      await request.post(`${E2E.mockUrl}/__billing`, { data: { trialAvailable: false } });
      await refreshPrices(page);
      await signIn(page, USERS.client);
      await open(page, "/billing/checkout?kind=buy&plan=agency&price=3");
      // The longest name of a card: the closed list writes it in one line, and that line is what makes a page wider
      const cards = page.getByTestId("test-cards").getByRole("combobox");
      await cards.tap();
      const names = await page.getByRole("option").allInnerTexts();
      const longest = names.reduce((one, other) => (other.length > one.length ? other : one), "");
      await page.getByRole("option", { name: longest }).tap();
      await expect(cards).toContainText(longest);
      await expectOnScreen(page, cards);
      await expectOnScreen(page, page.getByTestId("checkout-pay"));
      expect(await overflow(page)).toBe(0);
    });

    test("the size of a chart and its download are chosen inside its menu", async ({
      page,
      request,
    }) => {
      await request.post(`${E2E.mockUrl}/__reports`, { data: { on: true } });
      await signIn(page, USERS.owner);
      await open(page, "/reports/team");
      await page
        .getByRole("button", { name: /^Options of/ })
        .first()
        .tap();
      await page.getByRole("menuitem", { name: "Download" }).tap();
      const formats = page.getByRole("menuitem", { name: /Excel|PDF|CSV/ });
      await expect(formats.first()).toBeVisible();
      for (const format of await formats.all()) await expectOnScreen(page, format);
      expect(await overflow(page)).toBe(0);
    });
  });
}
