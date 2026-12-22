import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { USERS, fileOf, open, resetMock, signIn } from "./helpers";

const MEMBER = "mia.member@example.com";
/** A super admin of an app with companies (`USERS.superAdmin` is of one without them). */
const PLATFORM = "sue.super@example.com";
const aiOn = (request: APIRequestContext) =>
  request.post(`${E2E.mockUrl}/__ai`, { data: { on: true } });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await aiOn(request);
});

test.describe("the use of the AI", () => {
  test("the owner sees the company, and opens one person", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    await page.getByRole("link", { name: "Usage", exact: true }).click();
    await expect(page).toHaveURL(/\/org\/ai\/usage$/);
    const cards = page.getByTestId("usage-cards");
    await expect(cards.getByTestId("metric-ai-tokens-value")).toHaveText("186,000");
    await expect(cards.getByTestId("metric-ai-useful-value")).toHaveText("88%");
    await expect(page.getByTestId("usage-areas").getByText("Agents").first()).toBeVisible();
    // No model nor cost for a customer
    await expect(page.getByTestId("usage-models")).toHaveCount(0);
    await expectNoViolations(page, "company AI usage");
    await page.getByRole("link", { name: "Lucía Mora" }).click();
    await expect(page.getByText("Only Lucía Mora")).toBeVisible();
    await expect(cards.getByTestId("metric-ai-tokens-value")).toHaveText("71,000");
    await page.getByRole("link", { name: "See everybody" }).click();
    await expect(page.getByTestId("usage-people")).toBeVisible();
  });

  test("the file has the same numbers, for who may see them", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/ai/usage");
    const href = await page.getByTestId("usage-csv").getAttribute("href");
    const file = await page.request.get(href ?? "");
    expect(file.status()).toBe(200);
    expect(await file.text()).toContain("Person,Lucía Mora,12,0,71000,520");
    const platform = await fileOf(page, "/platform/ai/usage/csv");
    expect((await page.request.get(platform)).status()).toBe(403);
  });

  test("a member sees only their own use, in their account", async ({ page }) => {
    await signIn(page, MEMBER);
    await open(page, "/org/ai/usage");
    await expect(page.getByText("You don't have access")).toBeVisible();
  });

  test("my own use fits a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.owner);
    await open(page, "/account/ai");
    await expect(page.getByRole("heading", { name: "My AI usage" })).toBeVisible();
    await expect(page.getByTestId("metric-ai-tokens-value")).toHaveText("51,000");
    const wide = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(wide).toBeLessThanOrEqual(0);
  });

  test("the super admin sees the cost, the customers and a model that was stopped", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/ai/usage");
    await expect(page.getByTestId("metric-ai-cost-value")).toHaveText("$6.10");
    const customers = page.getByTestId("platform-customers");
    await expect(customers.getByText("Agencia Nube")).toBeVisible();
    // 3.2.5: the app itself pays nothing, but shows what its own use would cost
    await expect(customers.getByTestId("platform-app-equivalent")).toContainText("≈ 150");
    // The model by its name; its code only in the (i)
    await expect(page.getByTestId("platform-models").getByText("Qwen 2.5").first()).toBeVisible();
    await expect(page.getByTestId("platform-models").getByText("qwen2.5")).toBeHidden();
    await expectNoViolations(page, "platform AI usage");
  });

  test("the owner of a company never opens the page of the platform", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/platform/ai/usage");
    await expect(page.getByText("You don't have access")).toBeVisible();
  });
});
