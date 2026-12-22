import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, resetMock, signIn, useTheme } from "./helpers";

const MEMBER = "mia.member@example.com";

/** What the mock does next with the AI: `on` turns the module on. */
const aiMock = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__ai`, { data });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("the AI of a company (/org/ai)", () => {
  test("without the module ai there is no AI tab and the page is a 404", async ({ page }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await expect(page.getByRole("link", { name: "AI", exact: true })).toHaveCount(0);
    const response = await page.goto("/org/ai");
    expect(response?.status()).toBe(404);
  });

  test("a member without the billing of the company has no tab and no access", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, MEMBER);
    await open(page, "/org/ai");
    await expect(page.getByText("You don't have access")).toBeVisible();
    await expect(page.getByTestId("ai-company-cap")).toHaveCount(0);
  });

  test("the owner sets the cap of the company, of a role and of one person", async ({
    page,
    request,
  }) => {
    await aiMock(request, { on: true });
    await signIn(page, USERS.owner);
    await open(page, "/org/members");
    await page.getByRole("link", { name: "AI", exact: true }).click();
    await expect(page).toHaveURL(/\/org\/ai$/);

    // The whole company
    const company = page.getByTestId("ai-company-cap-field");
    await company.getByLabel("Credits per month", { exact: true }).fill("2000");
    await company.getByRole("button", { name: "Save" }).click();
    await expect(page.getByTestId("ai-company-used")).toHaveText(
      "0 of 2,000 credits used this month",
    );

    // Only the roles below the owner, and 0 is "No AI"
    const roles = page.getByTestId("ai-role-caps");
    await expect(roles.getByText("Manager", { exact: true })).toBeVisible();
    const support = page.getByTestId("ai-role-cap-support");
    await support.getByLabel("Support", { exact: true }).fill("0");
    await support.getByRole("button", { name: "Save" }).click();
    await expect(roles.getByText("No AI", { exact: true })).toBeVisible();
    // Emptied, the cap is gone
    await page.getByTestId("ai-role-cap-support").getByLabel("Support", { exact: true }).fill("");
    await page.getByTestId("ai-role-cap-support").getByRole("button", { name: "Save" }).click();
    await expect(roles.getByText("No AI", { exact: true })).toHaveCount(0);

    // A wrong number is refused before any call
    await page.getByTestId("ai-role-cap-member").getByLabel("Member", { exact: true }).fill("1.5");
    await page.getByTestId("ai-role-cap-member").getByRole("button", { name: "Save" }).click();
    await expect(
      page.getByText("Type a whole number, or leave it empty for no cap."),
    ).toBeVisible();

    // An exception for one person, and back to the cap of the role
    const add = page.getByTestId("ai-exception-add");
    await add.getByRole("combobox").click();
    await page.keyboard.type("Mia");
    await page.keyboard.press("Enter");
    await add.getByLabel("Credits per month", { exact: true }).fill("800");
    await add.getByRole("button", { name: "Add exception" }).click();
    const row = page.getByTestId(`ai-exception-${MEMBER}`);
    await expect(row).toContainText("0 of 800 used");
    await row.getByRole("button", { name: "Remove" }).click();
    await expect(row).toHaveCount(0);
    await expect(page.getByText("No one has an exception.")).toBeVisible();

    // What the plan gives of the AI
    await expect(page.getByTestId("ai-level")).toContainText(
      "The advanced AI is not in your plan.",
    );
  });

  test("on a phone the tab fits the screen", async ({ page, request }) => {
    await aiMock(request, { on: true });
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    await expect(page.getByTestId("ai-company-cap")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`passes axe, ${theme} theme`, async ({ page, request }) => {
      await aiMock(request, { on: true });
      await useTheme(page, theme);
      await signIn(page, USERS.owner);
      await open(page, "/org/ai");
      await expect(page.getByTestId("ai-company-cap")).toBeVisible();
      await expectNoViolations(page, `org ai ${theme}`);
    });
  }
});
