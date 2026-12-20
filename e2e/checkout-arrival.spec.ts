import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { E2E } from "./env";
import { USERS, open, refreshPrices, resetMock, signIn } from "./helpers";

/**
 * Paying inside the page (specs/110-saas-shapes-and-roles.md section 20). The permission to draw the form of the provider
 * belongs to the document the browser loaded: whichever way a person comes to the checkout, it has to be a new one.
 */

const billing = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__billing`, { data });

/** Whether this document may draw the frame of the provider (the test one lives in the backend). */
const mayDrawProvider = (page: Page): Promise<boolean> =>
  page.evaluate(
    (origin) =>
      new Promise<boolean>((resolve) => {
        let blocked = false;
        const frame = document.createElement("iframe");
        document.addEventListener(
          "securitypolicyviolation",
          () => {
            blocked = true;
            // Firefox does not load a frame it refused, so the answer comes here
            frame.remove();
            resolve(false);
          },
          { once: true },
        );
        frame.src = `${origin}/payments/fake/checkout/embedded?payment=none`;
        frame.addEventListener("load", () => {
          setTimeout(() => {
            frame.remove();
            resolve(!blocked);
          }, 200);
        });
        document.body.append(frame);
      }),
    E2E.mockUrl,
  );

async function canPayInside(page: Page): Promise<void> {
  await expect(page).toHaveURL(/\/billing\/checkout/);
  await expect(page.getByTestId("checkout-order")).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(await mayDrawProvider(page)).toBe(true);
}

test.beforeEach(async ({ request, page }) => {
  await resetMock(request);
  await refreshPrices(page);
});

test("buying a plan, and going back and forward from there", async ({ page, request }) => {
  await billing(request, { trialAvailable: false });
  await signIn(page, USERS.client);
  await open(page, "/billing/plans");
  // Only the checkout has it: no other page opens the door of the provider
  expect(await mayDrawProvider(page)).toBe(false);
  await page.locator('[data-plan="agency"]').getByTestId("buy-plan").first().click();
  await canPayInside(page);

  // By the menu to another page and back with the arrow of the browser, where no button is pressed
  await page
    .getByRole("list", { name: "Workspace" })
    .getByRole("link", { name: "Subscription" })
    .click();
  await expect(page).toHaveURL(/\/billing$/);
  await page.goBack();
  await canPayInside(page);
  await page.goBack();
  await expect(page).toHaveURL(/\/billing\/plans/);
  await page.goForward();
  await canPayInside(page);
});

test("changing the plan", async ({ page, request }) => {
  await billing(request, { sub: "activeAuto" });
  await signIn(page, USERS.client);
  await open(page, "/billing/plans");
  await page
    .locator('[data-plan="agency"]')
    .getByRole("button", { name: "Change to Agency" })
    .click();
  await page.getByTestId("change-pay").click();
  await canPayInside(page);
});

test("paying a renewal", async ({ page, request }) => {
  await billing(request, { sub: "payDue" });
  await signIn(page, USERS.client);
  await open(page, "/billing");
  await page.getByTestId("pay-now").click();
  await canPayInside(page);
});

test("from the notice of a payment that failed", async ({ page, request }) => {
  await billing(request, { sub: "pastDueManual" });
  await signIn(page, USERS.client);
  await open(page, "/documents");
  await page.getByTestId("notice-action").click();
  await canPayInside(page);
});

test("buying credits", async ({ page, request }) => {
  await billing(request, { trialAvailable: false });
  await signIn(page, USERS.client);
  await open(page, "/credits");
  await page.getByTestId("pack-buy-1").click();
  await canPayInside(page);
});
