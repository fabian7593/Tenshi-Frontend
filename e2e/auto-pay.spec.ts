import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, open, resetMock, signIn, useTheme } from "./helpers";

const CLIENT_WALLET = `user:${USERS.client}`;
const MEMBER = "mia.member@example.com";

/** What the mock does next when the credits run out: `card`, `overage` (the most of the plan), `pause`, `fail`. */
const autoPay = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__auto-pay`, { data });

const card = (page: Page) => page.getByTestId("auto-pay");
const save = (page: Page) => card(page).getByRole("button", { name: "Save", exact: true });

/** The automatic top-up as the client leaves it: the Starter pack ($5 for 500 credits), when 80 are left. */
async function chooseTopUp(page: Page) {
  await card(page)
    .getByRole("radio", { name: /Automatic top-up/ })
    .click();
  await card(page)
    .getByLabel("Buy it when fewer credits than this are left", { exact: true })
    .fill("80");
  await save(page).click();
  await expect(card(page).getByTestId("auto-pay-badge")).toHaveText("Automatic top-up");
}

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

test.describe("when the credits run out (/credits)", () => {
  test("the automatic top-up says the most a month, refuses a decimal and keeps what was saved", async ({
    page,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await expect(card(page).getByTestId("auto-pay-badge")).toHaveText("Off");
    await expect(save(page)).toBeDisabled();

    await card(page)
      .getByRole("radio", { name: /Automatic top-up/ })
      .click();
    // A tenth of the first pack and three purchases a month are offered from the start
    const threshold = card(page).getByLabel("Buy it when fewer credits than this are left", {
      exact: true,
    });
    await expect(threshold).toHaveValue("50");
    await expect(card(page).getByTestId("auto-pay-most")).toHaveText(
      "You spend at most $15 a month (3 × $5).",
    );
    await card(page).getByRole("button", { name: "One more" }).click();
    await expect(card(page).getByTestId("auto-pay-most")).toHaveText(
      "You spend at most $20 a month (4 × $5).",
    );

    await threshold.fill("1.5");
    await save(page).click();
    await expect(card(page).getByText("Type a whole number above 0.")).toBeVisible();
    await threshold.fill("80");
    await save(page).click();
    await expect(page.getByText("Saved", { exact: true })).toBeVisible();
    await expect(card(page).getByTestId("auto-pay-badge")).toHaveText("Automatic top-up");
    await expect(card(page).getByTestId("auto-pay-status")).toHaveText(
      "This month: 0 of 4 purchases.",
    );
    await expect(card(page)).toContainText("Charged to the card ending in 4242.");

    await page.reload();
    await expect(card(page).getByRole("radio", { name: /Automatic top-up/ })).toBeChecked();
    await expect(
      card(page).getByLabel("Buy it when fewer credits than this are left", { exact: true }),
    ).toHaveValue("80");

    // Off again: the AI stops when the credits run out, and the numbers stay for next time
    await card(page)
      .getByRole("radio", { name: /Stop the AI/ })
      .click();
    await save(page).click();
    await expect(card(page).getByTestId("auto-pay-badge")).toHaveText("Off");
    await card(page)
      .getByRole("radio", { name: /Automatic top-up/ })
      .click();
    await expect(
      card(page).getByLabel("Buy it when fewer credits than this are left", { exact: true }),
    ).toHaveValue("80");
  });

  test("paying at the end of the month only when the plan lends, and up to its most", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.client);
    await open(page, "/credits");
    const overage = card(page).getByRole("radio", { name: /Use now, pay at the end of the month/ });
    await expect(overage).toBeDisabled();
    await expect(card(page)).toContainText("Your plan does not include it.");

    await autoPay(request, { overage: 3000 });
    await page.reload();
    await overage.click();
    const limit = card(page).getByLabel("Most credits used before paying", { exact: true });
    await expect(card(page)).toContainText("Up to 3,000 credits with your plan.");
    await limit.fill("5000");
    await save(page).click();
    await expect(card(page).getByText("At most 3,000.")).toBeVisible();
    await limit.fill("2000");
    await expect(card(page).getByTestId("auto-pay-most")).toHaveText(
      "At most $20 when the month ends, at the price of the pack.",
    );
    await save(page).click();
    await expect(card(page).getByTestId("auto-pay-badge")).toHaveText("Overage");
  });

  test("without a card that can be charged it waits, and says where to add one", async ({
    page,
    request,
  }) => {
    await autoPay(request, { card: false });
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await expect(card(page).getByTestId("auto-pay-no-card")).toBeVisible();
    await expect(card(page).getByRole("link", { name: "Add a card" })).toHaveAttribute(
      "href",
      "/billing/payment-methods",
    );
    await expect(card(page).getByRole("radio", { name: /Automatic top-up/ })).toBeDisabled();
  });

  test("a charge that failed pauses it until it is charged again", async ({ page, request }) => {
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await chooseTopUp(page);
    await autoPay(request, { pause: CLIENT_WALLET, fail: true });
    await page.reload();
    await expect(card(page).getByTestId("auto-pay-badge")).toHaveText("Paused");
    const paused = card(page).getByTestId("auto-pay-paused");
    await expect(paused).toContainText("The last charge failed and the AI is paused.");

    await paused.getByRole("button", { name: "Charge again" }).click();
    await expect(
      page.getByText("The card was declined. Check it or use another one.", { exact: true }),
    ).toBeVisible();
    await autoPay(request, { fail: false });
    await paused.getByRole("button", { name: "Charge again" }).click();
    await expect(page.getByText("Charged. The AI goes on.", { exact: true })).toBeVisible();
    await expect(card(page).getByTestId("auto-pay-paused")).toHaveCount(0);
    await expect(card(page).getByTestId("auto-pay-badge")).toHaveText("Automatic top-up");
  });

  test("with companies only who holds the billing chooses, and the AI tab leads here", async ({
    page,
    request,
  }) => {
    await signIn(page, MEMBER);
    await open(page, "/credits");
    await expect(page.getByTestId("wallet-available")).toBeVisible();
    await expect(card(page)).toHaveCount(0);

    await page.context().clearCookies();
    await request.post(`${E2E.mockUrl}/__ai`, { data: { on: true } });
    await signIn(page, USERS.owner);
    await open(page, "/org/ai");
    await page
      .getByTestId("ai-when-out")
      .getByRole("link", { name: "Change it in Credits" })
      .click();
    await expect(page).toHaveURL(/\/credits#when-out$/);
    await chooseTopUp(page);
  });

  test("on a phone the card fits the screen", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, USERS.client);
    await open(page, "/credits");
    await card(page)
      .getByRole("radio", { name: /Automatic top-up/ })
      .click();
    await expect(card(page).getByTestId("auto-pay-most")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBeLessThanOrEqual(0);
  });

  for (const theme of THEMES) {
    test(`passes axe, ${theme} theme`, async ({ page, request }) => {
      await autoPay(request, { overage: 3000 });
      await useTheme(page, theme);
      await signIn(page, USERS.client);
      await open(page, "/credits");
      await card(page)
        .getByRole("radio", { name: /Automatic top-up/ })
        .click();
      await expect(card(page).getByTestId("auto-pay-most")).toBeVisible();
      await expectNoViolations(page, `auto-pay ${theme}`);
    });
  }
});
