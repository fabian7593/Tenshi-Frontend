import { expect, test, type APIRequestContext } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, resetMock, signIn, useTheme } from "./helpers";

const SINGLE = "user:ana.client@example.com";

/** The saved methods of the mock: `owner` + `methods`, `renews` (an automatic renewal), `providers`. */
const methods = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__methods`, { data });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("payment methods", () => {
  test("adding a card makes it the principal, a second one can be the backup, and nothing is charged", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/billing/payment-methods");
    await expect(page.getByRole("link", { name: "Payment methods" }).first()).toBeVisible();
    await expect(page.getByText("No saved payment methods yet")).toBeVisible();

    // The button says what it does (a text that is also a group of texts once showed its key)
    await expect(page.getByTestId("method-add")).toHaveText("Add payment method");
    await page.getByTestId("method-add").click();
    await page.getByTestId("method-start").click();
    // The provider's page sends the person back, and the page confirms the method once
    await expect(page.getByTestId("methods-notice")).toContainText("Nothing was charged");
    await expect(page).toHaveURL(/\/billing\/payment-methods$/);
    const rows = page.getByTestId("method-row");
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toHaveAttribute("data-role", "principal");
    await expect(rows.first()).toContainText("Mastercard •••• 4444");

    await page.getByTestId("method-add").click();
    await page.getByTestId("method-start").click();
    await expect(rows).toHaveCount(2);
    await expect(page.getByTestId("backup-tip")).toBeVisible();
    await rows
      .nth(1)
      .getByRole("button", { name: /Actions for/ })
      .click();
    await page.getByRole("menuitem", { name: "Use as backup" }).click();
    await expect(page.getByTestId("methods-notice")).toContainText("It is now the backup.");
    await expect(rows.nth(1)).toHaveAttribute("data-role", "backup");
    await expect(rows.nth(1)).toContainText("Google Pay");
  });

  test("the principal of a renewing subscription cannot be removed until another one is the principal", async ({
    page,
    request,
  }) => {
    await methods(request, {
      owner: SINGLE,
      renews: true,
      methods: [
        { brand: "visa", last4: "4242", wallet: null },
        { brand: "mastercard", last4: "4444", wallet: null },
      ],
    });
    await signIn(page, USERS.client);
    await open(page, "/billing/payment-methods");
    const rows = page.getByTestId("method-row");
    await expect(rows).toHaveCount(2);
    await expect(rows.first()).toContainText("Visa •••• 4242");
    await rows
      .first()
      .getByRole("button", { name: /Actions for/ })
      .click();
    await expect(page.getByTestId("remove-blocked")).toContainText(
      "make another method the principal first",
    );
    await expect(page.getByRole("menuitem", { name: /Remove/ })).toHaveAttribute(
      "data-disabled",
      "",
    );
    await page.keyboard.press("Escape");

    await rows
      .nth(1)
      .getByRole("button", { name: /Actions for/ })
      .click();
    await page.getByRole("menuitem", { name: "Make principal" }).click();
    await expect(page.getByTestId("methods-notice")).toContainText("It is now the principal.");
    await expect(rows.first()).toContainText("Mastercard •••• 4444");

    await rows
      .nth(1)
      .getByRole("button", { name: /Actions for/ })
      .click();
    await page.getByRole("menuitem", { name: /Remove/ }).click();
    await expect(page.getByRole("dialog")).toContainText("Remove Visa •••• 4242?");
    await page.getByRole("dialog").getByRole("button", { name: "Remove" }).click();
    await expect(page.getByTestId("methods-notice")).toContainText("Payment method removed.");
    await expect(rows).toHaveCount(1);
  });

  test("phone: the list and its actions fit at 390", async ({ page, request }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await methods(request, {
      owner: SINGLE,
      methods: [{ brand: "visa", last4: "4242", wallet: null }],
    });
    await signIn(page, USERS.client);
    await open(page, "/billing/payment-methods");
    await expect(page.getByTestId("method-row")).toHaveCount(1);
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    expect(width).toBeLessThanOrEqual(390);
    await page
      .getByRole("button", { name: /Actions for/ })
      .and(page.locator(":visible"))
      .click();
    await expect(page.getByRole("menuitem", { name: /Remove/ })).toBeVisible();
  });

  test("the same card again: nothing new is added, and the page says so", async ({
    page,
    request,
  }) => {
    await methods(request, {
      owner: SINGLE,
      methods: [{ brand: "visa", last4: "4242", wallet: null }],
      same: true,
    });
    await signIn(page, USERS.client);
    await open(page, "/billing/payment-methods");
    const rows = page.getByTestId("method-row");
    await expect(rows).toHaveCount(1);
    await page.getByTestId("method-add").click();
    await page.getByTestId("method-start").click();
    await expect(page.getByTestId("methods-notice")).toContainText("That card was already saved");
    await expect(page).toHaveURL(/\/billing\/payment-methods$/);
    await expect(rows).toHaveCount(1);
  });

  test("a card the provider never described still has a name", async ({ page, request }) => {
    // A card saved before 2.1x keeps only its reference: no brand, no digits, no expiry
    await methods(request, {
      owner: SINGLE,
      methods: [{ brand: "", last4: null, wallet: null, exp_month: null, exp_year: null }],
    });
    await signIn(page, USERS.client);
    await open(page, "/billing/payment-methods");
    const row = page.getByTestId("method-row");
    await expect(row).toHaveCount(1);
    await expect(row).toContainText("Saved card");
    await expect(row.getByRole("button", { name: "Actions for Saved card" })).toBeVisible();
  });

  for (const theme of THEMES) {
    test(`the page and its add dialog have no accessibility violations (${theme})`, async ({
      page,
      request,
    }) => {
      await methods(request, {
        owner: SINGLE,
        renews: true,
        methods: [
          { brand: "visa", last4: "4242", wallet: null },
          { brand: "visa", last4: "1881", wallet: "apple_pay" },
        ],
      });
      await signIn(page, USERS.client);
      await useTheme(page, theme);
      await open(page, "/billing/payment-methods");
      await expect(page.getByTestId("method-row")).toHaveCount(2);
      await expectNoViolations(page, `payment methods ${theme}`);
      await page.getByTestId("method-add").click();
      await expect(page.getByTestId("add-method")).toBeVisible();
      await expectNoViolations(page, `add payment method ${theme}`);
    });
  }
});
