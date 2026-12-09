import { expect, test, type Page } from "@playwright/test";
import { E2E } from "./env";
import { open, resetMock, signIn } from "./helpers";

const MIA = "mia.member@example.com";

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  // Mia has 2 companies; 8 more make 10 options, so the search shows
  const response = await request.post(`${E2E.mockUrl}/__companies`, {
    data: { email: MIA, count: 8 },
  });
  expect(response.ok()).toBe(true);
});

const trigger = (page: Page) =>
  page
    .getByRole("button", { name: /^Company:/ })
    .and(page.locator(":visible"))
    .first();

for (const [label, size] of [
  ["a computer", { width: 1366, height: 800 }],
  ["a phone", { width: 390, height: 844 }],
] as const) {
  test.describe(`the company search on ${label}`, () => {
    test.use({ viewport: size });

    test("finds a company without accents, with the keyboard, and enters it", async ({ page }) => {
      await signIn(page, MIA);
      await open(page, "/app");
      await trigger(page).click();
      const search = page.getByRole("searchbox", { name: "Search company" });
      await expect(search).toBeFocused();
      await search.fill("cafe");
      await expect(page.getByText("Café Extra 02")).toBeVisible();
      await expect(page.getByText("Extra 03")).toHaveCount(0);
      await page.keyboard.press("Enter");
      await expect(trigger(page)).toContainText("Café Extra 02");
    });

    test("says when nothing matches and Esc closes it", async ({ page }) => {
      await signIn(page, MIA);
      await open(page, "/app");
      await trigger(page).click();
      await page.getByRole("searchbox", { name: "Search company" }).fill("zzzz");
      await expect(page.getByText("No company matches")).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page.getByRole("searchbox")).toHaveCount(0);
    });

    test("See all companies opens My account, with its own search and pages", async ({ page }) => {
      await signIn(page, MIA);
      await open(page, "/app");
      await trigger(page).click();
      await page.getByText("See all companies").click();
      await expect(page).toHaveURL(/\/account\/companies/);
      const list = page.getByTestId("my-companies");
      await expect(list.getByTestId("my-company")).toHaveCount(9);
      await page.getByRole("searchbox", { name: "Search company" }).fill("extra 0");
      await expect(list.getByTestId("my-company")).toHaveCount(8);
      await page.getByRole("searchbox", { name: "Search company" }).fill("nothing here");
      await expect(page.getByText("No company matches")).toBeVisible();
    });
  });
}

test("My companies pages the list by 20", async ({ page, request }) => {
  await resetMock(request);
  await request.post(`${E2E.mockUrl}/__companies`, { data: { email: MIA, count: 60 } });
  await signIn(page, MIA);
  await open(page, "/account/companies");
  const items = page.getByTestId("my-company");
  await expect(items).toHaveCount(20);
  await page.getByRole("button", { name: "Next page" }).click();
  await expect(page.getByText("Page 2 of 4")).toBeVisible();
});
