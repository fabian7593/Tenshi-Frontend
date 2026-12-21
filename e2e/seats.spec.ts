import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  inLanguage,
  open,
  overflow,
  refreshPrices,
  resetMock,
  signIn,
  useTheme,
} from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";

/**
 * A plan paid per person (backend 2.1r): choosing how many, changing it, and the person who does not fit. The plan "Team"
 * of the mock costs $7 per person a month; its period is at the middle, so a seat added today costs half of it.
 */
const CARL = "carl.closer@example.com";
const HOOLI = "org-5";
const ACME = "org-1";
const OWNER = "olga.owner@example.com";

interface Payment {
  amount: number;
  status: string;
  purpose: string;
}
const control = (request: APIRequestContext, path: string, data: Record<string, unknown> = {}) =>
  request.post(`${E2E.mockUrl}${path}`, { data });
const payments = async (request: APIRequestContext): Promise<Payment[]> =>
  ((await (await control(request, "/__billing")).json()) as { payments: Payment[] }).payments;

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

/** Puts the Team plan on sale and leaves the company with the subscription the test starts from. */
async function setUp(
  page: Page,
  request: APIRequestContext,
  data: Record<string, unknown>,
): Promise<void> {
  await control(request, "/__billing", { perSeat: true, ...data });
  await refreshPrices(page);
}

const team = (page: Page) => page.locator('[data-plan="team"]');
const people = (page: Page) => page.getByRole("spinbutton", { name: "Number of people" });
const more = (page: Page) => page.getByRole("button", { name: "One person more" });
const less = (page: Page) => page.getByRole("button", { name: "One person less" });
const change = (page: Page) => page.getByTestId("seats-change");
const quote = (page: Page) => page.getByTestId("seats-quote");

async function payWithTheCard(page: Page): Promise<void> {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name: "Card that works" }).click();
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toBeVisible();
}

async function invite(page: Page, email: string): Promise<void> {
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByRole("button", { name: "Send invitation" }).click();
}

test.describe("choosing how many people", () => {
  test("the price page starts at one person and the total follows the number", async ({
    page,
    request,
  }) => {
    await setUp(page, request, {});
    await open(page, "/pricing");
    await expect(team(page).getByTestId("price-amount")).toHaveText("$7");
    await expect(team(page).getByTestId("price-shape")).toHaveText("per person per month");
    const picker = team(page).getByRole("spinbutton", { name: "Number of people" });
    await expect(picker).toHaveValue("1");
    await expect(team(page).getByRole("button", { name: "One person less" })).toBeDisabled();
    for (let press = 0; press < 4; press += 1)
      await team(page).getByRole("button", { name: "One person more" }).click();
    await expect(team(page).getByTestId("seat-total")).toHaveText("5 people · $35 per month");
    // A number can be typed too, and the yearly price keeps it
    await picker.fill("12");
    await picker.blur();
    await page.getByRole("button", { name: "Yearly" }).click();
    await expect(team(page).getByTestId("seat-total")).toHaveText("12 people · $840 per year");
    // The plans with one price for the company look the same as ever
    await expect(page.locator('[data-plan="pro"]').getByTestId("seat-total")).toHaveCount(0);
  });

  test("five people chosen before registering arrive at the payment", async ({ page, request }) => {
    await setUp(page, request, { sub: "none", owner: USERS.client, trialAvailable: false });
    await open(page, "/pricing");
    const card = team(page);
    for (let press = 0; press < 4; press += 1)
      await card.getByRole("button", { name: "One person more" }).click();
    await card.getByRole("link", { name: "Choose Team" }).click();
    await expect(page).toHaveURL(/\/register\?plan=team&price=5&seats=5$/);
    await page.getByLabel("First name").fill("Ana");
    await page.getByLabel("Last name").fill("Client");
    await page.getByLabel("Email", { exact: true }).fill(USERS.client);
    await page.getByLabel("Password", { exact: true }).fill(TEST_PASSWORD);
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
    const saved = (await (await control(request, "/__intents")).json()) as {
      intents: Record<string, unknown>;
    };
    expect(saved.intents[USERS.client]).toEqual({ plan_code: "team", price_id: 5, quantity: 5 });

    // The account signs in later, anywhere: the plan and the number are waiting
    await page.context().clearCookies();
    await signIn(page, USERS.client);
    await expect(page).toHaveURL(/\/billing\/plans/);
    await expect(people(page)).toHaveValue("5");
    await team(page).getByTestId("buy-plan").click();
    await expect(page).toHaveURL(/kind=buy&plan=team&price=5&seats=5/);
    await expect(page.getByTestId("checkout-seats")).toHaveText("5 seats × $7");
    await expect(page.getByTestId("checkout-total")).toContainText("$35");
  });
});

test.describe("the seats of a company", () => {
  test("buys three, invites the fourth, and buys the seat right there", async ({
    page,
    request,
  }) => {
    // Three people in the company: that is where the control starts and the least it accepts
    await control(request, "/__people", { id: HOOLI, count: 2 });
    await setUp(page, request, { sub: "none", owner: HOOLI, trialAvailable: false });
    await signIn(page, CARL);
    await open(page, "/billing/plans");
    await expect(people(page)).toHaveValue("3");
    await expect(less(page)).toBeDisabled();
    await expect(page.getByTestId("seat-min")).toContainText("3 people are in now");
    await team(page).getByTestId("buy-plan").click();
    await expect(page.getByTestId("checkout-seats")).toHaveText("3 seats × $7");
    await expect(page.getByTestId("checkout-total")).toContainText("$21");
    await payWithTheCard(page);
    expect((await payments(request)).map((item) => item.amount)).toEqual([2100]);

    // The fourth does not fit: the offer is on the same screen, with its price
    await open(page, "/org/invitations");
    const offer = page.getByTestId("seat-offer");
    await expect(offer).toContainText("All 3 seats are taken");
    await expect(page.getByTestId("seat-offer-price")).toContainText("Today you pay");
    await expect(page.getByTestId("seat-offer-price")).toContainText("$28 per month for 4 seats");
    // One thing to do at a time: the form comes back when there is a place
    await expect(page.getByRole("button", { name: "Send invitation" })).toHaveCount(0);
    await expectNoViolations(page, "/org/invitations with the offer");
    await page.getByTestId("seat-buy").click();
    await expect(page).toHaveURL(/kind=seats&seats=4&from=invitations/);
    await expect(page.getByTestId("checkout-seats-note")).toHaveText(
      "Your billing date does not change.",
    );
    await payWithTheCard(page);

    // And goes on inviting
    await page.getByTestId("checkout-to-invite").click();
    await expect(page).toHaveURL(/\/org\/invitations/);
    await expect(page.getByTestId("seat-offer")).toHaveCount(0);
    await invite(page, "fourth.person@example.com");
    await expect(page.getByTestId("delivery")).toContainText("fourth.person@example.com");
  });

  test("a company that filled up meanwhile gets the offer in the refused invitation", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { sub: "team", owner: HOOLI, seats: 2 });
    await signIn(page, CARL);
    await open(page, "/org/invitations");
    await expect(page.getByTestId("seat-offer")).toHaveCount(0);
    await control(request, "/__people", { id: HOOLI, count: 1 });
    await invite(page, "late.guest@example.com");
    const sheet = page.getByRole("dialog");
    await expect(sheet).toContainText("There is no free seat");
    // Half of the month is left: a seat of $7 costs $3.50 today
    await expect(sheet.getByTestId("seat-offer-price")).toContainText("Today you pay $3.50");
    await expect(sheet.getByRole("link", { name: "Buy 1 more seat" })).toBeVisible();
    await expect(sheet.getByRole("link", { name: /change plan/i })).toHaveCount(0);
    await expectNoViolations(page, "the sheet of the seats");
  });

  test("who cannot pay reads whom to ask", async ({ page, request }) => {
    await setUp(page, request, { sub: "team", owner: ACME, seats: 6 });
    await signIn(page, "mara.manager@example.com");
    await open(page, "/org/invitations");
    const offer = page.getByTestId("seat-offer");
    await expect(offer).toContainText("All 6 seats are taken");
    await expect(offer).toContainText("Ask the owner");
    await expect(page.getByTestId("seat-buy")).toHaveCount(0);
    await expect(page.getByTestId("seat-offer-price")).toHaveCount(0);
  });

  test("raises three seats to five in the middle of the month, and pays seven dollars", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { sub: "team", owner: HOOLI, seats: 3 });
    await signIn(page, CARL);
    await open(page, "/billing");
    await expect(page.getByTestId("seats-used")).toHaveText("1 of 3 in use");
    await change(page).click();
    await expect(people(page)).toHaveValue("3");
    await expect(quote(page)).toHaveAttribute("data-state", "same");
    await more(page).click();
    await more(page).click();
    await expect(quote(page)).toContainText(
      /Today you pay \$7 for 2 more seats, until .+\. After that, \$35 per month\. Your billing date does not change\./,
    );
    await expectNoViolations(page, "the dialog of the seats");
    await page.getByTestId("seats-pay").click();
    await expect(page).toHaveURL(/kind=seats&seats=5/);
    await expect(page.getByTestId("checkout-total")).toContainText("$7");
    await payWithTheCard(page);
    expect((await payments(request)).at(-1)).toMatchObject({ amount: 700, status: "succeeded" });

    await open(page, "/billing");
    await expect(page.getByTestId("seats-used")).toHaveText("1 of 5 in use");
    // The receipt says what was bought: two seats until the end of the period
    await open(page, "/billing/receipts");
    await page.getByTestId("receipt-item").first().click();
    await expect(page.getByTestId("receipt-detail")).toContainText("2 added seats × $7.00");
  });

  test("lowers the seats for the next period, and undoes it", async ({ page, request }) => {
    await setUp(page, request, { sub: "team", owner: HOOLI, seats: 5 });
    await signIn(page, CARL);
    await open(page, "/billing");
    await change(page).click();
    await less(page).click();
    await expect(quote(page)).toContainText(
      /From .+ you will have 4 seats and pay \$28 per month\. Nothing changes today\./,
    );
    await page.getByTestId("seats-confirm").click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByTestId("seats-used")).toHaveText("1 of 5 in use");
    const notice = page.getByTestId("subscription-scheduled");
    await expect(notice).toContainText("you will have 4 seats");
    expect(await payments(request)).toHaveLength(0);

    await notice.getByRole("button", { name: "Undo" }).click();
    await expect(notice).toHaveCount(0);
    await expect(page.getByText("Done. You keep the seats you have.").first()).toBeVisible();
    await expect(page.getByTestId("seats-used")).toHaveText("1 of 5 in use");
  });

  test("does not go below the people there are, and says how many are over if one came in", async ({
    page,
    request,
  }) => {
    await control(request, "/__people", { id: HOOLI, count: 2 });
    await setUp(page, request, { sub: "team", owner: HOOLI, seats: 5 });
    await signIn(page, CARL);
    await open(page, "/billing");
    await expect(page.getByTestId("seats-used")).toHaveText("3 of 5 in use");
    await change(page).click();
    await less(page).click();
    await less(page).click();
    await expect(people(page)).toHaveValue("3");
    await expect(less(page)).toBeDisabled();
    await expect(page.getByTestId("seat-min")).toContainText(
      "3 people are in now, counting invitations",
    );
    await expect(quote(page)).toHaveAttribute("data-state", "ready");

    // Two people come in before the button is pressed: the backend refuses and the dialog says how many are over
    await control(request, "/__people", { id: HOOLI, count: 2 });
    await page.getByTestId("seats-confirm").click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toContainText("There is not a seat for everybody");
    await expect(dialog).toContainText("You have 5 people, counting invitations");
    await expect(dialog).toContainText("Remove 2 first");
    await expect(dialog.getByRole("link", { name: /members/i })).toHaveAttribute(
      "href",
      "/org/members",
    );
  });
});

test.describe("the screens of the seats", () => {
  for (const theme of THEMES)
    for (const width of [1366, 390])
      test(`have no violations nor sideways scroll (${theme}, ${width} px)`, async ({
        page,
        request,
      }) => {
        await page.setViewportSize({ width, height: 900 });
        await useTheme(page, theme);
        await setUp(page, request, { sub: "team", owner: ACME, seats: 6 });
        await open(page, "/pricing");
        await expect(team(page).getByTestId("seat-total")).toBeVisible();
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        await expectNoViolations(page, `/pricing per person ${theme} ${width}`);

        await signIn(page, OWNER);
        for (const path of ["/billing", "/billing/plans", "/org/members", "/org/invitations"]) {
          await open(page, path);
          expect(await overflow(page), path).toBeLessThanOrEqual(0);
          await expectNoViolations(page, `${path} ${theme} ${width}`);
        }
        await open(page, "/billing");
        await change(page).click();
        await more(page).click();
        await expect(quote(page)).toHaveAttribute("data-state", "ready");
        expect(await overflow(page)).toBeLessThanOrEqual(0);
        await expectNoViolations(page, `the dialog ${theme} ${width}`);
      });

  test("read in Portuguese, with the number, the amounts and the dates of the language", async ({
    page,
    request,
  }) => {
    await setUp(page, request, { sub: "team", owner: HOOLI, seats: 3 });
    await signIn(page, CARL);
    await open(page, "/billing");
    await inLanguage(page, "Português", "pt-BR");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(page.getByTestId("seats-used")).toHaveText("1 de 3 em uso");
    // The name of the plan comes in the language of the page
    await expect(page.getByRole("main")).toContainText("Equipe");
    await change(page).click();
    const dialog = page.getByRole("dialog");
    await dialog.getByRole("button", { name: "Uma pessoa a mais" }).click();
    await expect(quote(page)).toContainText(/Hoje você paga .*3,50 por mais 1 assento/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await expectNoViolations(page, "the dialog in pt-BR");
  });
});
