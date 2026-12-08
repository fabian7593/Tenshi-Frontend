import type { Page } from "@playwright/test";
import { createOwner, sessionInCompany } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { adminToken, sharedPlans } from "./platform";
import { open, refreshPrices, signIn } from "./ui";

/**
 * The payments side of the platform, against the real backend: the super admin approves a transfer, gives back part of a
 * card payment and makes a coupon that a customer then uses. The fake provider stands in for the real ones.
 */

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64",
);

const checkout = (plan: { code: string; priceIds: number[] }) =>
  `/billing/checkout?kind=buy&plan=${plan.code}&price=${String(plan.priceIds[0] ?? 0)}`;

const pickCard = async (page: Page, name: string) => {
  await page.getByTestId("test-cards").getByRole("combobox").click();
  await page.getByRole("option", { name }).click();
};

const signOut = async (page: Page) => {
  await page.context().clearCookies();
};

test("the super admin approves a transfer from the platform and the plan starts", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Platform Transfer Co");
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, checkout(plans.basic));
  await page.getByRole("radio", { name: /Bank transfer|Transfer|Manual/i }).check();
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("manual-payment")).toBeVisible();
  await page
    .locator('input[type="file"]')
    .setInputFiles({ name: "receipt.png", mimeType: "image/png", buffer: PNG });
  await page.getByTestId("proof-send").click();
  await expect(page.getByTestId("manual-in-review")).toBeVisible();

  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const payments = await real.api.checked("/me/payments", { token });
  const id = Number(dig(payments.body, "data", 0, "id"));
  expect(id).toBeGreaterThan(0);

  await signOut(page);
  await signIn(page, real.settings.superAdmin.email, real.settings.superAdmin.password);
  await open(page, `/platform/payments/${String(id)}`);
  await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "pending");
  await expect(page.getByTestId("admin-proofs")).toContainText("receipt.png");
  await page.getByTestId("approve-open").click();
  await page.getByRole("dialog").getByTestId("approve-confirm").click();
  await expect(page.getByText("Payment approved.", { exact: true })).toBeVisible();
  await expect(page.getByTestId("payment-status")).toHaveAttribute("data-status", "succeeded");

  const after = await real.api.checked("/me/subscription", { token });
  expect(dig(after.body, "data", "subscription", "status")).toBe("active");
});

test("the super admin gives back part of a payment and the amounts come from the backend", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Platform Refund Co");
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, checkout(plans.basic));
  await pickCard(page, "Card that works");
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");

  const token = await sessionInCompany(real.api, owner.email, owner.password);
  const payments = await real.api.checked("/me/payments", { token });
  const id = Number(dig(payments.body, "data", 0, "id"));
  const amount = Number(dig(payments.body, "data", 0, "amount"));
  expect(id).toBeGreaterThan(0);
  expect(amount).toBeGreaterThan(1000);

  await signOut(page);
  await signIn(page, real.settings.superAdmin.email, real.settings.superAdmin.password);
  await open(page, `/platform/payments/${String(id)}`);
  await page.getByTestId("refund-open").click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("radio", { name: /Part of it/ }).click();
  await dialog.getByLabel(/Amount to give back/).fill("5");
  await dialog.getByTestId("refund-typed").fill("5");
  await dialog.getByTestId("refund-confirm").click();
  await expect(page.getByTestId("refund-item")).toHaveCount(1);
  await expect(page.getByTestId("admin-refunded")).toContainText("$5");
  await expect(page.getByTestId("payment-status")).toHaveAttribute(
    "data-status",
    "partially_refunded",
  );

  const one = await real.api.checked(`/payments/${String(id)}`, {
    token: await adminToken(real),
    contractPath: "/payments/{id}",
  });
  expect(dig(one.body, "data", "amount_refunded")).toBe(500);
  expect(dig(one.body, "data", "status")).toBe("partially_refunded");
});

test("a coupon made in the platform is used by a customer in the checkout", async ({
  page,
  real,
}) => {
  const plans = await sharedPlans(real);
  const owner = await createOwner(real, "Platform Coupon Co");
  const code = `PL${real.settings.runId.replace(/[^A-Za-z0-9]/g, "").slice(-8)}`.toUpperCase();

  await signIn(page, real.settings.superAdmin.email, real.settings.superAdmin.password);
  await open(page, "/platform/coupons/new");
  await page.getByLabel(/^Code/).fill(code);
  await page.getByLabel(/^Name/).fill(`Platform ${code}`);
  await page.getByLabel(/^Percent off/).fill("25");
  await page.getByTestId("coupon-save").click();
  await expect(page.getByText("Coupon created.", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: code })).toBeVisible();

  await signOut(page);
  await signIn(page, owner.email, owner.password);
  await refreshPrices(page);
  await open(page, checkout(plans.top));
  await page.getByTestId("coupon-open").click();
  await page.getByTestId("coupon-input").fill(code);
  await page.getByTestId("coupon-apply").click();
  await expect(page.getByTestId("coupon-applied")).toBeVisible();
  await pickCard(page, "Card that works");
  await page.getByTestId("checkout-pay").click();
  await expect(page.getByTestId("checkout-success")).toContainText("Payment confirmed");

  // From now on the coupon was used: the platform shows it and offers to archive it, never to delete it
  await signOut(page);
  await signIn(page, real.settings.superAdmin.email, real.settings.superAdmin.password);
  await open(page, "/platform/coupons");
  await page.getByRole("searchbox").fill(code);
  await page.getByRole("link", { name: code }).click();
  await expect(page.getByTestId("coupon-usage")).toHaveText("1");
  await expect(page.getByTestId("coupon-delete")).toHaveCount(0);
  await page.getByTestId("coupon-archive").click();
  await page
    .locator('[role="alertdialog"], [role="dialog"]')
    .getByRole("button", { name: "Archive", exact: true })
    .click();
  await expect(page.getByText(`Coupon ${code} archived.`, { exact: true })).toBeVisible();
});
