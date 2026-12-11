import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { E2E } from "./env";
import { THEMES, USERS, fileOf, open, resetMock, signIn, useTheme } from "./helpers";

const PLATFORM = USERS.superAdmin;

const metrics = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__metrics`, { data });
const billing = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__billing`, { data });

test.beforeEach(async ({ request }) => {
  await resetMock(request);
});

/** The card (a card with money has one line per currency). */
const value = (page: Page, id: string) => page.getByTestId(`metric-${id}`);
const overflow = (page: Page) =>
  page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

test.describe("the business panel", () => {
  test("the cards show the money by currency, never added together, with the definition of each one", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("Business metrics");
    await expect(value(page, "mrr")).toContainText("$125.00");
    await expect(value(page, "mrr")).toContainText("4,500.00");
    await expect(value(page, "arr")).toContainText("$1,500.00");
    await expect(value(page, "active")).toContainText("12");
    // New paying customers = new subscriptions + trials converted (5 + 3 in 30 days)
    await expect(value(page, "new-paying")).toContainText("8");

    // The definition of the backend, one tap away and readable with the keyboard
    const help = page.getByRole("button", { name: "What is MRR?" });
    await help.focus();
    await page.keyboard.press("Enter");
    await expect(page.getByText(/Monthly recurring revenue now/)).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("the range selector moves the numbers, and the MRR toggle leaves the grace days out", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics");
    await page.getByTestId("range-90d").click();
    await expect(page).toHaveURL(/range=90d/);
    await expect(value(page, "new-paying")).toContainText("24");
    await page.getByTestId("range-12m").click();
    await expect(page).toHaveURL(/range=12m/);

    await expect(page.getByTestId("mrr-toggle")).toHaveAttribute("aria-checked", "true");
    await page.getByTestId("mrr-toggle").click();
    await expect(page).toHaveURL(/mrr=exclude/);
    await expect(page.getByTestId("mrr-toggle")).toHaveAttribute("aria-checked", "false");
    await expect(value(page, "mrr")).toContainText("$110.00");
    // The range is kept when the toggle changes
    await expect(page).toHaveURL(/range=12m/);
  });

  test("the paid seats have their card only when the app sells per person", async ({
    page,
    request,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics");
    await expect(value(page, "active")).toBeVisible();
    await expect(value(page, "paid-seats")).toHaveCount(0);
    await metrics(request, { paidSeats: 42 });
    await open(page, "/platform/metrics");
    await expect(value(page, "paid-seats")).toContainText("42");
  });

  test("a custom range is validated and sent to the backend as whole days", async ({ page }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics?range=custom&from=2026-01-01&to=2026-01-31");
    await expect(page.getByTestId("metrics-range")).toContainText("2026");
    await expect(page.getByTestId("range-invalid")).toHaveCount(0);
    // More than 366 days is not accepted: the last 30 days are shown with a reason
    await open(page, "/platform/metrics?range=custom&from=2024-01-01&to=2026-01-31");
    await expect(page.getByTestId("range-invalid")).toContainText("366");
    await expect(page).toHaveURL(/metrics/);
    // The form applies a range
    await open(page, "/platform/metrics");
    await page
      .getByTestId("range-custom-label")
      .click()
      .catch(() => undefined);
    await page.getByLabel("From", { exact: true }).fill("2026-02-01");
    await page.getByLabel("To", { exact: true }).fill("2026-02-28");
    await page.getByTestId("range-apply").click();
    await expect(page).toHaveURL(/from=2026-02-01/);
    await expect(page.getByTestId("metrics-range")).toContainText("2026");
  });

  test("every reason of churn has its text and the charts have a table with the same numbers", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics?range=12m");
    const reasons = page.getByTestId("chart-reasons");
    await expect(reasons).toBeVisible();
    // 11 reasons of the backend, none shown as a raw code
    await expect(reasons.locator('[data-testid^="reason-"]')).toHaveCount(11);
    await expect(reasons).not.toContainText(/too_expensive|not_using|missing_features/);
    await expect(
      page.getByRole("group", { name: /Horizontal bars with the subscriptions/ }),
    ).toBeVisible();
    await expect(page.getByRole("group", { name: /Bar chart of new and ended/ })).toBeVisible();

    const plans = page.getByTestId("chart-plans");
    await plans.getByText("Show as a table").click();
    await expect(plans.getByRole("table")).toContainText("Pro");
    // A plan that no longer exists is named as removed instead of leaving an empty cell
    await expect(plans.getByRole("table")).toContainText("Plan removed");
  });

  test("no data says so instead of showing zeros as results", async ({ page, request }) => {
    await metrics(request, { empty: true });
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics");
    await expect(page.getByTestId("metric-cards")).toBeVisible();
    await expect(value(page, "mrr")).toContainText("No amounts");
    await expect(value(page, "conversion")).toContainText("No data");
  });

  test("the CSV is made by the web server with the same numbers and the range of the page", async ({
    page,
  }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics?range=90d");
    const link = page.getByTestId("metrics-csv");
    const href = await link.getAttribute("href");
    expect(href).toContain("/platform/metrics/csv");
    expect(href).toContain("range=90d");
    const response = await page.request.get(href ?? "");
    expect(response.status()).toBe(200);
    expect(response.headers()["content-type"]).toContain("text/csv");
    expect(response.headers()["content-disposition"]).toContain("attachment");
    const text = await response.text();
    expect(text).toContain("section,metric,currency,value");
    expect(text).toContain("now,mrr,USD,12500");
    expect(text).toContain("now,mrr,CRC,450000");
    expect(text).toContain("range,new_paying_customers,,24");
    expect(text).toContain("churned_by_reason,unknown");
  });

  test("a company admin has no entry, no page and no CSV; the module billing off hides it for all", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await page.goto("/");
    await expect(page.getByRole("link", { name: "Business metrics" })).toHaveCount(0);
    await page.goto("/platform/metrics");
    await expect(page.getByTestId("metric-cards")).toHaveCount(0);
    const csv = await page.request.get(await fileOf(page, "/platform/metrics/csv"));
    expect(csv.status()).toBe(403);

    await page.context().clearCookies();
    await billing(request, { on: false });
    await signIn(page, PLATFORM);
    await page.goto("/platform/metrics");
    await expect(page.getByTestId("metric-cards")).toHaveCount(0);
    await expect(page.getByRole("link", { name: "Business metrics" })).toHaveCount(0);
  });

  test("the entry is in the platform menu for who can read the metrics", async ({ page }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/users");
    await expect(
      page.getByRole("link", { name: "Business metrics" }).and(page.locator(":visible")).first(),
    ).toBeVisible();
  });
});

test.describe("the exact value of a chart", () => {
  for (const [label, size] of [
    ["1366", { width: 1366, height: 800 }],
    ["390", { width: 390, height: 844 }],
  ] as const) {
    test(`a month shows its numbers with the mouse, the keyboard and a tap at ${label}`, async ({
      page,
    }) => {
      await page.setViewportSize(size);
      await signIn(page, PLATFORM);
      await open(page, "/platform/metrics?range=12m");
      const months = page.getByTestId("chart-months").getByTestId("chart-month");
      await expect(months).toHaveCount(12);
      const tip = page.getByTestId("chart-months").getByTestId("chart-tip");
      await expect(tip).toHaveCount(0);

      // The mouse: the month and the exact values, inside the screen
      await months.nth(5).hover();
      await expect(tip).toBeVisible();
      await expect(tip).toContainText(/New: \d/);
      await expect(tip).toContainText(/Ended: \d/);
      const box = await tip.boundingBox();
      expect(box).not.toBeNull();
      expect(box?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(size.width);

      // The keyboard: Tab enters, the arrows move, Esc closes
      await page.mouse.move(0, 0);
      await months.nth(0).focus();
      await expect(tip).toBeVisible();
      await page.keyboard.press("ArrowRight");
      await expect(months.nth(1)).toBeFocused();
      await page.keyboard.press("End");
      await expect(months.nth(11)).toBeFocused();
      const last = await tip.boundingBox();
      expect((last?.x ?? 0) + (last?.width ?? 0)).toBeLessThanOrEqual(size.width);
      await page.keyboard.press("Escape");
      await expect(tip).toHaveCount(0);

      // A tap (a click) opens it too
      await months.nth(0).click();
      await expect(tip).toBeVisible();
      const first = await tip.boundingBox();
      expect(first?.x ?? -1).toBeGreaterThanOrEqual(0);
      expect(await overflow(page)).toBeLessThanOrEqual(0);
    });
  }

  test("the table for screen readers is still there", async ({ page }) => {
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics?range=12m");
    await page.getByTestId("chart-months").getByText("Show as a table").click();
    await expect(page.getByTestId("chart-months").getByRole("table")).toBeVisible();
  });
});

test.describe("looks and keyboard", () => {
  for (const theme of THEMES) {
    test(`the panel passes axe in ${theme}`, async ({ page }) => {
      await useTheme(page, theme);
      await signIn(page, PLATFORM);
      await open(page, "/platform/metrics?range=12m");
      await expect(page.getByTestId("chart-months")).toBeVisible();
      await expectNoViolations(page, `metrics ${theme}`);
    });
  }

  test("on a phone nothing overflows and the range is reached with the keyboard", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await signIn(page, PLATFORM);
    await open(page, "/platform/metrics");
    expect(await overflow(page)).toBeLessThanOrEqual(0);
    await page.getByTestId("range-90d").focus();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/range=90d/);
    expect(await overflow(page)).toBeLessThanOrEqual(0);
  });
});
