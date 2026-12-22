import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import {
  THEMES,
  USERS,
  open,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
  visible,
} from "./helpers";

const PLATFORM = "sue.super@example.com";

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const row = (page: Page, company: string) =>
  page.getByRole("row").filter({ has: page.getByRole("link", { name: company, exact: true }) });
const menu = async (page: Page, company: string, action: string) => {
  await page.getByRole("button", { name: `Actions for ${company}` }).click();
  await page.getByRole("menuitem", { name: action }).click();
};
const dayFromNow = (days: number): string =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

test.describe("the subscriptions of the platform", () => {
  test("the super admin lists them, filters and finds the plan of a company", async ({ page }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/subscriptions");
    await expect(page.getByRole("heading", { name: "Subscriptions", level: 1 })).toBeVisible();
    await expect(row(page, "Acme Inc.")).toContainText("Pro");
    await expect(row(page, "Hooli")).toContainText("Active");
    await expect(page.getByRole("link", { name: "Globex", exact: true })).toHaveCount(0);

    await page.getByRole("searchbox").fill("hool");
    await expect(page).toHaveURL(/q=hool/);
    await expect(row(page, "Hooli")).toBeVisible();
    await expect(page.getByRole("link", { name: "Acme Inc.", exact: true })).toHaveCount(0);

    await open(page, "/platform/organizations/org-5");
    await expect(page.getByTestId("company-plan-card")).toContainText("Pro");
    await open(page, "/platform/organizations/org-2");
    await expect(page.getByTestId("company-plan-card")).toContainText("default plan");
  });

  test("gives a plan to a company, extends it, cancels at the end and ends it now", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/subscriptions");

    // Give: Globex has no subscription of its own
    await page.getByRole("button", { name: "Give a plan" }).click();
    let dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("button", { name: "Give plan" })).toBeDisabled();
    await dialog.getByPlaceholder("Search by name").fill("glob");
    await dialog.getByRole("radio", { name: /Globex/ }).click();
    await dialog.getByRole("combobox", { name: "Plan" }).click();
    await page.getByRole("option", { name: "Agency" }).click();
    // With no end is the first choice: one line says that nothing is charged
    await expect(dialog.getByRole("radio", { name: "No end date" })).toBeChecked();
    await expect(dialog.getByTestId("gift-note")).toContainText("Nothing is charged.");
    await dialog.getByRole("button", { name: "Give plan" }).click();
    await expect(page.getByText("Plan given.", { exact: true })).toBeVisible();
    await expect(row(page, "Globex")).toContainText("Agency");
    await expect(row(page, "Globex").getByTestId("complimentary-badge")).toHaveText(
      "Complimentary",
    );
    await expect(row(page, "Globex")).toContainText("No end date");
    await expect(row(page, "Globex")).toContainText("No charge");
    await open(page, "/platform/organizations/org-2");
    const card = page.getByTestId("company-plan-card");
    await expect(card.getByTestId("complimentary-badge")).toBeVisible();
    await expect(card).toContainText("No end date");
    // A gift with no end has no day to move
    await expect(card.getByRole("button", { name: "Extend the end" })).toHaveCount(0);
    await open(page, "/platform/subscriptions");
    await expect(row(page, "Acme Inc.").getByTestId("complimentary-badge")).toHaveCount(0);

    // Extend: a day in the past is refused by the form, a day in the future is saved
    await menu(page, "Hooli", "Extend the end");
    dialog = page.getByRole("dialog");
    await dialog.getByLabel("Last day", { exact: true }).fill(dayFromNow(-2));
    await expect(dialog.getByText("The day must be in the future.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Save the day" })).toBeDisabled();
    await dialog.getByLabel("Last day", { exact: true }).fill(dayFromNow(90));
    await dialog.getByRole("button", { name: "Save the day" }).click();
    await expect(page.getByText("End date saved.", { exact: true })).toBeVisible();

    // Cancel at the end of the period
    await menu(page, "Globex", "Cancel at the end of the period");
    await page.getByRole("dialog").getByRole("button", { name: "Cancel at the end" }).click();
    await expect(
      page.getByText("It will end at the end of the period.", { exact: true }),
    ).toBeVisible();
    await expect(row(page, "Globex")).toContainText("Ends soon");

    // End now: the name of the company is typed first
    await menu(page, "Hooli", "End now");
    dialog = page.getByRole("dialog");
    const end = dialog.getByRole("button", { name: "End now" });
    await expect(end).toBeDisabled();
    await dialog.getByLabel(/^Type .* to confirm/).fill("Hooli");
    await end.click();
    await expect(page.getByText("Subscription ended.", { exact: true })).toBeVisible();
    await expect(row(page, "Hooli")).toContainText("Canceled");
  });

  test("gives a plan until a date, from the page of the company, and moves its end", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/organizations/org-2");
    const card = page.getByTestId("company-plan-card");
    await card.getByRole("button", { name: "Give a plan" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox", { name: "Plan" }).click();
    await page.getByRole("option", { name: "Pro" }).click();
    await dialog.getByRole("radio", { name: "Until a date" }).click();
    await expect(dialog.getByRole("button", { name: "Give plan" })).toBeDisabled();
    await dialog.getByLabel("Last day", { exact: true }).fill(dayFromNow(-1));
    await expect(dialog.getByText("The day must be in the future.")).toBeVisible();
    await dialog.getByLabel("Last day", { exact: true }).fill(dayFromNow(200));
    await dialog.getByRole("button", { name: "Give plan" }).click();
    await expect(page.getByText("Plan given.", { exact: true })).toBeVisible();
    const day = (days: number) =>
      new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" }).format(
        new Date(dayFromNow(days)),
      );
    await expect(card).toContainText(day(200));
    // It ends by itself: its day moves, and there is nothing to cancel at the end
    await expect(card.getByRole("button", { name: "Cancel at the end of the period" })).toHaveCount(
      0,
    );
    await card.getByRole("button", { name: "Extend the end" }).click();
    await expect(dialog.getByLabel("Last day", { exact: true })).toHaveValue(dayFromNow(200));
    await dialog.getByLabel("Last day", { exact: true }).fill(dayFromNow(300));
    await dialog.getByRole("button", { name: "Save the day" }).click();
    await expect(card).toContainText(day(300));
  });

  test("a gift can be for a number of people, and the plan of who pays is not changed here", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/organizations/org-2");
    const card = page.getByTestId("company-plan-card");
    await card.getByRole("button", { name: "Give a plan" }).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("combobox", { name: "Plan" }).click();
    await page.getByRole("option", { name: "Pro" }).click();
    await dialog.getByLabel("People", { exact: true }).fill("2.5");
    await expect(dialog.getByText(/Write a whole number from 1/)).toBeVisible();
    await dialog.getByLabel("People", { exact: true }).fill("30");
    await dialog.getByRole("button", { name: "Give plan" }).click();
    await expect(page.getByText("Plan given.", { exact: true })).toBeVisible();
    await expect(card).toContainText("30");
    await open(page, "/platform/subscriptions");
    await expect(row(page, "Globex")).toContainText("30 seats");

    // Who pays changes the plan from their own account: the menu does not offer it
    const items = async (company: string) => {
      await page.getByRole("button", { name: `Actions for ${company}` }).click();
      const names = await page.getByRole("menuitem").allInnerTexts();
      await page.keyboard.press("Escape");
      return names;
    };
    expect(await items("Globex")).toContain("Change plan");
    expect(await items("Hooli")).not.toContain("Change plan");
  });

  test("a company admin and a client do not see the subscriptions of the platform", async ({
    page,
  }) => {
    for (const email of [USERS.owner, USERS.client, USERS.admin]) {
      await signIn(page, email);
      await expect(page.getByRole("link", { name: "Subscriptions", exact: true })).toHaveCount(0);
      await open(page, "/platform/subscriptions");
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
      await page.context().clearCookies();
    }
  });

  test("the list holds on a phone", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, PLATFORM);
    await open(page, "/platform/subscriptions");
    await expect(visible(page, "link", "Acme Inc.")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await open(page, "/platform/organizations/org-5");
    await expect(page.getByTestId("company-plan-card")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`have no accessibility violations in ${theme}`, async ({ page }) => {
      await useTheme(page, theme);
      await signIn(page, PLATFORM);
      await open(page, "/platform/subscriptions");
      await expect(page.getByRole("heading", { name: "Subscriptions", level: 1 })).toBeVisible();
      await expectNoViolations(page, `the subscriptions (${theme})`);
      await open(page, "/platform/organizations/org-5");
      await expect(page.getByTestId("company-plan-card")).toBeVisible();
      await expectNoViolations(page, `the plan of a company (${theme})`);
      await page.getByRole("button", { name: "End now" }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page, `the dialog to end it (${theme})`, true);
    });
  }
});
