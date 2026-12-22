import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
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

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const planLink = (page: Page, name: string) => page.getByRole("link", { name, exact: true });
const priceCard = (page: Page, code: string) =>
  page.locator(`[data-testid="price-card"][data-plan="${code}"]`);
const priceRows = (page: Page) => page.getByTestId("price-row");

test.describe("the plans of the platform", () => {
  test("the super admin sees every plan with its status, subscribers and menu entry", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans");
    await expect(page.getByRole("heading", { name: "Plans", level: 1 })).toBeVisible();
    for (const name of ["Free", "Pro", "Agency", "Partner"])
      await expect(planLink(page, name)).toBeVisible();
    await expect(visible(page, "link", "Plans").first()).toBeVisible();
    await expect(page.getByText("Default", { exact: true }).first()).toBeVisible();
    await expect(page.getByRole("cell", { name: "4 (2 in trial)" })).toBeVisible();

    // Search by name or code, and filter by "shown on the price page"
    await page.getByRole("searchbox").fill("agen");
    await expect(planLink(page, "Agency")).toBeVisible();
    await expect(planLink(page, "Pro")).toHaveCount(0);
    await open(page, "/platform/plans?is_public=false");
    await expect(planLink(page, "Partner")).toBeVisible();
    await expect(planLink(page, "Pro")).toHaveCount(0);
  });

  test("creates a plan with its first price and it appears on the price page", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans");
    await page.getByRole("link", { name: "New plan" }).click();
    await expect(page).toHaveURL(/\/platform\/plans\/new$/);
    await page.getByLabel("Name", { exact: true }).fill("Starter");
    // The code comes out of the name: nobody has to write it
    await expect(page.getByLabel("Code", { exact: true })).toHaveValue("starter");
    await page.getByLabel("Description", { exact: true }).fill("A small plan to begin with.");
    // The amount is in the one currency of the project, said in words; it is typed in decimals, the screen shows what
    // it will be stored as, and the card previews it
    await expect(
      page.getByText(
        "In US dollars, the currency of the whole project, with decimals, for example 9.99. It is the final price.",
      ),
    ).toBeVisible();
    await page.getByLabel("Amount", { exact: true }).fill("5.50");
    await expect(page.getByText("It will be saved as $5.50.")).toBeVisible();
    const preview = page.getByRole("complementary", { name: "Preview" });
    await expect(preview.getByText("Starter")).toBeVisible();
    await expect(preview.getByTestId("price-amount")).toHaveText("$5.50");

    await page.getByRole("button", { name: "Create plan" }).click();
    await expect(page).toHaveURL(/\/platform\/plans$/);
    await expect(planLink(page, "Starter")).toBeVisible();

    await open(page, "/pricing");
    await expect(priceCard(page, "starter")).toBeVisible();
    await expect(priceCard(page, "starter").getByTestId("price-amount")).toHaveText("$5.50");
    await expect(priceCard(page, "starter")).toContainText("A small plan to begin with.");
  });

  test("a discount for 6 and 12 months is put on sale, and the price page says what it saves", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans/new");
    await page.getByRole("textbox", { name: "Name", exact: true }).fill("Terms");
    await page.getByTestId("plan-limit-members").fill("8");
    await page.getByRole("textbox", { name: "Amount" }).fill("10");
    await page.getByTestId("term-6").fill("10");
    await page.getByTestId("term-12").fill("20");
    await expect(page.getByText("They pay $54 every 6 months and save $6.")).toBeVisible();
    await page.getByRole("button", { name: "Create plan" }).click();
    await expect(page).toHaveURL(/\/platform\/plans$/);

    await open(page, "/pricing");
    const card = priceCard(page, "terms");
    await expect(card).toContainText("Up to 8 people");
    await page.getByTestId("pay-ways").getByText("Every 6 months").click();
    await expect(card.getByTestId("price-amount")).toHaveText("$54");
    await expect(card.getByTestId("price-saving")).toHaveText("Save 10% · $9 a month");
  });

  test("on a phone every (i) opens inside the screen and never widens the page", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 360, height: 740 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans/2");
    // What is folded too (the technical details, more limits, one of your own): every (i) of the editor is tried
    const folded = page.locator("main details:not([open]) > summary:visible");
    for (let opened = 0; opened < 20 && (await folded.count()) > 0; opened++)
      await folded.first().click();
    // Whatever it is called ("About …", "More about …")
    const tips = page.locator("main [data-info-tip]:visible");
    const count = await tips.count();
    expect(count).toBeGreaterThan(8);
    for (let index = 0; index < count; index++) {
      await tips.nth(index).scrollIntoViewIfNeeded();
      await tips.nth(index).click();
      const note = page.getByRole("note");
      await expect(note).toBeVisible();
      const box = await note.boundingBox();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 999)).toBeLessThanOrEqual(360);
      expect(await overflow(page)).toBe(0);
      await page.keyboard.press("Escape");
      await expect(note).toHaveCount(0);
    }
  });

  test("a code that is taken is refused with a text of the web", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans/new");
    await page.getByLabel("Name", { exact: true }).fill("Another Pro");
    await page.getByText("Technical details").click();
    await page.getByLabel("Code", { exact: true }).fill("pro");
    await page.getByRole("button", { name: "Create plan" }).click();
    await expect(page.getByText(/A plan with this code already exists/)).toBeVisible();
    await expect(page.getByText("Code is already taken.")).toBeVisible();
    await expect(page).toHaveURL(/\/platform\/plans\/new$/);
    // The message of the backend never reaches the screen
    await expect(page.getByText("The plan code is already taken")).toHaveCount(0);
  });

  test("a plan is edited, the code is fixed, and the price page shows the change", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans");
    await planLink(page, "Pro").click();
    await expect(page).toHaveURL(/\/platform\/plans\/2$/);
    await expect(page.getByRole("heading", { name: "Pro", level: 1 })).toBeVisible();
    await expect(page.getByLabel("Code", { exact: true })).toBeDisabled();
    await page.getByLabel("Description", { exact: true }).fill("Everything a growing team needs.");
    await page.getByRole("button", { name: "Save plan" }).click();
    await expect(page).toHaveURL(/\/platform\/plans$/);

    await open(page, "/pricing");
    await expect(priceCard(page, "pro")).toContainText("Everything a growing team needs.");
  });

  test("a price in use is archived, never edited, and the screen says so before", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans/2");
    // The rule is written on the screen before anything is tried
    await expect(page.getByTestId("prices-rule")).toContainText("never changes");
    await expect(priceRows(page)).toHaveCount(2);
    // The preview has the selector of the price page, with the ways of paying of this plan
    await page.getByRole("button", { name: "Yearly" }).click();
    await expect(priceCard(page, "pro").getByTestId("price-amount")).toHaveText("$190");

    // The monthly price has subscribers: the change is refused and the way out is to archive it
    await priceRows(page).first().getByRole("button", { name: "Edit" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText(/This plan has subscribers/)).toBeVisible();
    await dialog.getByLabel("Amount", { exact: true }).fill("21");
    await dialog.getByRole("button", { name: "Save price" }).click();
    await expect(dialog.getByTestId("price-in-use")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Save price" })).toHaveCount(0);
    await dialog.getByRole("button", { name: "Archive this price" }).click();
    await expect(dialog).toHaveCount(0);

    const archived = page.locator('[data-testid="price-row"][data-status="archived"]');
    await expect(archived).toHaveCount(1);
    // It kept its old amount: archived, not edited
    await expect(archived).toContainText("$19 per month");
    await expect(archived.getByRole("button", { name: "Edit" })).toHaveCount(0);
    const mock = await request.get(`${E2E.mockUrl}/__calls`);
    const calls = (await mock.json()) as { method: string; path: string; status: number }[];
    expect(calls.some((call) => call.path === "/plan_price/edit" && call.status === 409)).toBe(
      true,
    );

    // A price nobody uses does change
    await page
      .locator('[data-testid="price-row"][data-status="active"]')
      .getByRole("button", { name: "Edit" })
      .click();
    await page.getByRole("dialog").getByLabel("Amount", { exact: true }).fill("200");
    await page.getByRole("dialog").getByRole("button", { name: "Save price" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(priceRows(page).filter({ hasText: "$200 per year" })).toHaveCount(1);
  });

  test("adds a price to a plan and archives a plan, but not the default one", async ({ page }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans/4");
    await page.getByRole("button", { name: "Add a price" }).click();
    const dialog = page.getByRole("dialog");
    // Each type says what it is
    await expect(dialog.getByText("Paid once")).toBeVisible();
    await dialog.getByLabel("Paid once").check();
    await dialog.getByLabel("Amount", { exact: true }).fill("299");
    await dialog.getByRole("button", { name: "Add price" }).click();
    await expect(priceRows(page).filter({ hasText: "$299 one-time payment" })).toHaveCount(1);

    await open(page, "/platform/plans");
    await visible(page, "button", "Actions for Free").click();
    await expect(page.getByRole("menuitem", { name: "Edit" })).toBeVisible();
    await expect(page.getByRole("menuitem", { name: "Archive" })).toHaveCount(0);
    await page.keyboard.press("Escape");

    await visible(page, "button", "Actions for Agency").click();
    await page.getByRole("menuitem", { name: "Archive" }).click();
    await page.getByRole("button", { name: "Archive plan" }).click();
    // The toast, not the live region that also reads it aloud for a moment ("Notifications Agency archived")
    await expect(page.getByText("Agency archived", { exact: true })).toBeVisible();

    await open(page, "/pricing");
    await expect(priceCard(page, "agency")).toHaveCount(0);
  });

  test("a price per person shows what five people pay, and the price page sells it so", async ({
    page,
  }) => {
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans/3");
    await page.getByRole("button", { name: "Add a price" }).click();
    const dialog = page.getByRole("dialog");
    const person = dialog.getByRole("radio", { name: /^Per person/ });
    await expect(dialog.getByRole("radio", { name: /^Per company/ })).toBeChecked();
    await dialog.getByLabel("Amount", { exact: true }).fill("7");
    await expect(dialog.getByTestId("charge-example")).toHaveText(
      "With 1 person or with 20, the company pays $7 per month.",
    );
    await person.check();
    await expect(dialog.getByTestId("charge-example")).toHaveText("5 people pay $35 per month.");
    // An agency gives each client that many people too: it is said before saving
    await expect(dialog.getByTestId("charge-agency")).toBeVisible();

    // A price paid once has no next charge: per person is off and says why
    await dialog.getByLabel("Paid once").check();
    await expect(person).toBeDisabled();
    await expect(dialog).toContainText("Not for a price paid once");
    await dialog.getByRole("button", { name: "Cancel" }).click();

    await open(page, "/platform/plans/new");
    await page.getByLabel("Name", { exact: true }).fill("Crew");
    await page.getByLabel("Amount", { exact: true }).fill("7");
    await page.getByRole("radio", { name: /^Per person/ }).check();
    const preview = page.getByRole("complementary", { name: "Preview" });
    await expect(preview.getByTestId("price-shape")).toHaveText("per person per month");
    await page.getByRole("button", { name: "Create plan" }).click();
    await expect(page).toHaveURL(/\/platform\/plans$/);
    await open(page, "/pricing");
    await expect(priceCard(page, "crew").getByTestId("seat-total")).toHaveText(
      "1 person · $7 per month",
    );
  });

  test("a company admin and a client do not see the plans of the platform", async ({ page }) => {
    for (const email of [USERS.owner, USERS.client, USERS.admin]) {
      await signIn(page, email);
      // The entry of the menu: the first step of the home may say "See the plans", the ones a customer buys
      await expect(page.getByRole("link", { name: "Plans", exact: true })).toHaveCount(0);
      await open(page, "/platform/plans");
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
      await open(page, "/platform/plans/new");
      await expect(page.getByRole("heading", { name: "You don't have access" })).toBeVisible();
      await page.context().clearCookies();
    }
  });

  test("the list and the editor hold on a phone, and a section folds", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.superAdmin);
    await open(page, "/platform/plans");
    await expect(planLink(page, "Pro")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await open(page, "/platform/plans/2");
    await expect(page.getByTestId("plan-editor")).toBeVisible();
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    const limits = page.getByTestId("section-limits");
    await expect(limits).toHaveAttribute("open", "");
    // Its own summary, not the ones of what is folded inside it
    await limits.locator(":scope > summary").click();
    await expect(limits).not.toHaveAttribute("open", "");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`the list and the editor have no accessibility violations (${theme})`, async ({
      page,
    }) => {
      await useTheme(page, theme);
      await signIn(page, USERS.superAdmin);
      for (const path of ["/platform/plans", "/platform/plans/new", "/platform/plans/2"]) {
        await open(page, path);
        await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
        await expectNoViolations(page, `${path} ${theme}`);
      }
    });
  }
});
