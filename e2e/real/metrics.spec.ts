import { createOwner, sessionInCompany, subscribe } from "./accounts";
import { fileOf } from "../helpers";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { adminToken, sharedPlans } from "./platform";
import { open, signIn } from "./ui";

/**
 * The business panel against the real backend: the super admin reads it (and the answer fits the contract), a customer
 * who cancels with a reason shows up in the numbers, and a company admin gets 403 and has no entry.
 */

const scheduled = (body: unknown): number => {
  const value = dig(body, "data", "counts", "cancel_scheduled");
  return typeof value === "number" ? value : -1;
};

test("a customer cancels with a reason and the panel of the super admin counts it", async ({
  page,
  browser,
  real,
}) => {
  const plans = await sharedPlans(real);
  const token = await adminToken(real);
  const before = await real.api.checked("/subscriptions/metrics", { token });

  const owner = await createOwner(real, `Cancel Co ${real.settings.runId}`);
  await subscribe(real.api, owner, {
    code: plans.basic.code,
    priceId: plans.basic.priceIds[0] ?? 0,
  });
  await signIn(page, owner.email, owner.password);
  await open(page, "/billing");
  await page.getByRole("button", { name: "Cancel subscription" }).click();
  const dialog = page.getByRole("dialog");
  // The reasons come from the capabilities of the backend
  await dialog.getByRole("combobox", { name: /Why are you leaving/ }).click();
  await page.getByRole("option", { name: "It is too expensive" }).click();
  await dialog.getByRole("button", { name: "Cancel subscription" }).click();
  await expect(page.getByText(/^Subscription canceled\. You keep your access until/)).toBeVisible();

  const after = await real.api.checked("/subscriptions/metrics", { token });
  expect(scheduled(after.body)).toBeGreaterThan(scheduled(before.body));

  // The super admin sees it on the panel, on the web
  const admin = real.settings.superAdmin;
  const second = await browser.newPage({ baseURL: real.settings.webOrigin });
  await signIn(second, admin.email, admin.password);
  await open(second, "/platform/metrics");
  await expect(second.getByRole("heading", { level: 1 })).toHaveText("Business metrics");
  await expect(second.getByTestId("metric-cancel-scheduled-value")).not.toHaveText("0");
  await expect(second.getByTestId("metric-cards")).toBeVisible();
  const csv = await second.request.get(await fileOf(second, "/platform/metrics/csv?range=90d"));
  expect(csv.status()).toBe(200);
  expect(await csv.text()).toContain("section,metric,currency,value");
  await second.close();
});

test("a company admin gets 403 from the backend and has no entry or page for the panel", async ({
  page,
  real,
}) => {
  const owner = await createOwner(real, "Panel Co");
  const session = await sessionInCompany(real.api, owner.email, owner.password);
  const refused = await real.api.call("/subscriptions/metrics", { token: session });
  expect(refused.status).toBe(403);

  await signIn(page, owner.email, owner.password);
  await open(page, "/");
  await expect(page.getByRole("link", { name: "Business metrics" })).toHaveCount(0);
  await open(page, "/platform/metrics");
  await expect(page.getByTestId("metric-cards")).toHaveCount(0);
  const csv = await page.request.get(await fileOf(page, "/platform/metrics/csv"));
  expect(csv.status()).toBe(403);
});
