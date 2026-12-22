import type { Page } from "@playwright/test";
import { createOwner, sessionInCompany } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { adminToken, sharedPlans } from "./platform";
import { open, refreshPrices, signIn } from "./ui";

/**
 * What the customer pays, against the real backend: the bank that asks for confirmation, the hosted page of the provider,
 * a transfer with its receipt, a coupon, the receipt of a payment and a renewal. The fake provider stands in for the
 * real ones: its pages are served by the backend itself (`COMPANY.BACKEND_HOST`).
 */

const pickCard = async (page: Page, name: string) => {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name }).click();
};

const checkout = (plan: { code: string; priceIds: number[] }) =>
  `/billing/checkout?kind=buy&plan=${plan.code}&price=${String(plan.priceIds[0] ?? 0)}`;

test("a card that asks for confirmation goes to the page of the bank and the plan starts when the backend says so", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Bank Co");
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, checkout(plans.top));
  await pickCard(page, "Card that asks for confirmation (3-D Secure)");
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByRole("heading", { name: /3-D Secure/ })).toBeVisible();
  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const before = await real.api.checked("/me/subscription", { token });
  expect(dig(before.body, "data", "subscription")).toBeNull();

  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
    timeout: 30_000,
  });
  const after = await real.api.checked("/me/subscription", { token });
  expect(dig(after.body, "data", "subscription", "status")).toBe("active");
});

test("the hosted page of the provider pays once, and the next period is paid by hand for the amount the backend says", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Hosted Co");
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, checkout(plans.basic));
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByRole("button", { name: "Pay once" })).toBeVisible();
  await page.getByRole("button", { name: "Pay once" }).click();
  await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
    timeout: 30_000,
  });

  // The card was not saved: the subscription does not renew by itself and says what the next period costs
  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const mine = await real.api.checked("/me/subscription", { token });
  const next = dig(mine.body, "data", "subscription", "next_charge", "total");
  expect(next).toBe(2000);
  await open(page, "/billing/checkout?kind=renew");
  await expect(page.getByTestId("checkout-total")).toContainText("$20");
  await page.getByTestId("checkout-pay").click();
  await page.getByRole("button", { name: "Pay once" }).click();
  await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
    timeout: 30_000,
  });
  const payments = await real.api.checked("/me/payments", { token });
  const rows = (dig(payments.body, "data") ?? []) as { status: string; amount: number }[];
  expect(rows.filter((row) => row.status === "succeeded").map((row) => row.amount)).toEqual([
    2000, 2000,
  ]);
});

test("a coupon of the super admin takes its discount off, the receipt says it and its PDF downloads", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Coupon Co");
  const code = `E2E${real.settings.runId.replace(/[^A-Za-z0-9]/g, "").slice(-8)}`.toUpperCase();
  const made = await real.api.call("/coupon/add", {
    method: "POST",
    token: await adminToken(real),
    body: {
      code,
      name: `E2E ${code}`,
      discount_type: "percent",
      percent_off: 20,
      duration: "once",
    },
  });
  expect([200, 201]).toContain(made.status);

  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, checkout(plans.top));
  await page.getByTestId("coupon-open").click();
  await page.getByTestId("coupon-input").fill("not-a-coupon-at-all");
  await page.getByTestId("coupon-apply").click();
  await expect(page.getByRole("alert").filter({ hasText: /does not exist/ })).toBeVisible();
  await page.getByTestId("coupon-input").fill(code);
  await page.getByTestId("coupon-apply").click();
  await expect(page.getByTestId("coupon-applied")).toBeVisible();
  await expect(page.getByTestId("checkout-total")).toContainText("$40");
  await pickCard(page, "Card that works");
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");

  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const payments = await real.api.checked("/me/payments", { token });
  const rows = (dig(payments.body, "data") ?? []) as { status: string; amount: number }[];
  expect(rows.filter((row) => row.status === "succeeded").map((row) => row.amount)).toEqual([4000]);

  // My payments, the receipt and its PDF
  await open(page, "/billing/payments");
  await expect(page.getByTestId("payment-status").first()).toHaveAttribute(
    "data-status",
    "succeeded",
  );
  await open(page, "/billing/receipts");
  await expect(page.getByTestId("receipt-item")).toHaveCount(1);
  await page.getByTestId("receipt-item").click();
  await expect(page.getByTestId("receipt-total")).toContainText("$40");
  const href = await page.getByTestId("receipt-pdf").getAttribute("href");
  const pdf = await page.request.get(href ?? "");
  expect(pdf.status()).toBe(200);
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
});

test("a transfer takes the receipt and waits in review until the super admin approves it", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Transfer Co");
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, checkout(plans.basic));
  await page.getByRole("radio", { name: /Bank transfer|Transfer|Manual/i }).check();
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("manual-payment")).toBeVisible();
  await expect(page.getByLabel("Reference")).toHaveValue(/\S/);
  await page.locator('input[type="file"]').setInputFiles({
    name: "receipt.png",
    mimeType: "image/png",
    buffer: Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
      "base64",
    ),
  });
  await page.getByTestId("proof-send").click();
  await expect(page.getByTestId("manual-in-review")).toBeVisible();

  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const payments = await real.api.checked("/me/payments", { token });
  const rows = (dig(payments.body, "data") ?? []) as { id: number; status: string }[];
  expect(rows).toHaveLength(1);
  expect(rows[0]?.status).toBe("pending");
  const subscription = await real.api.checked("/me/subscription", { token });
  expect(dig(subscription.body, "data", "subscription")).toBeNull();

  const approved = await real.api.call(`/payments/${String(rows[0]?.id)}/approve`, {
    method: "POST",
    token: await adminToken(real),
    body: { note: "Transfer received" },
  });
  expect(approved.status).toBe(200);
  await open(page, "/billing/payments");
  await expect(page.getByTestId("payment-status").first()).toHaveAttribute(
    "data-status",
    "succeeded",
  );
  const after = await real.api.checked("/me/subscription", { token });
  expect(dig(after.body, "data", "subscription", "status")).toBe("active");
});

test("a billing details form saves and comes back", async ({ page, real }) => {
  const owner = await createOwner(real, "Details Co");
  await signIn(page, owner.email, owner.password);
  await open(page, "/billing/details");
  await page.getByTestId("details-legal_name").fill("Details Co SA");
  // The country is chosen by its name, never typed as a code
  await page.getByRole("combobox", { name: "Country" }).click();
  await page.getByPlaceholder("Search a country").fill("Costa");
  await page.getByRole("option", { name: "Costa Rica" }).click();
  await page.getByTestId("details-save").click();
  await expect(page.getByText("Billing details saved.").first()).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("details-legal_name")).toHaveValue("Details Co SA");
});
