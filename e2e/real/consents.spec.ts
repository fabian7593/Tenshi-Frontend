import { createOwner, requiredConsents, sessionInCompany } from "./accounts";
import { dig } from "./api";
import { expect, test } from "./fixtures";
import { open, signIn } from "./ui";

/**
 * An account that withdrew a text it had accepted: the web holds the pages of the app behind one screen ("Accept the
 * terms to continue") until it is accepted again. The account area stays open. The backend decides (`consents_missing`).
 */
test("an account that lacks the terms sees the gate, does not pass until it accepts, and then goes on", async ({
  page,
  real,
}) => {
  const owner = await createOwner(real, "Terms Co");
  const token = owner.token;

  // The person withdrew the terms of service (the backend lists what is missing now)
  const withdrawn = await real.api.call("/privacy/consents/terms", { method: "DELETE", token });
  expect(withdrawn.status).toBe(200);
  const context = await real.api.checked("/me/context", { token });
  expect(dig(context.body, "data", "consents_missing")).toEqual([
    { type: "terms", version: expect.any(String) as unknown },
  ]);

  await signIn(page, owner.email, owner.password);
  await open(page, "/app");
  await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toBeVisible();
  // Only the text that is missing is asked
  await expect(page.locator('input[name^="consent_"]')).toHaveCount(1);

  // The pages of the app are not drawn at all: the answer is a redirect to the gate
  const response = await page.request.get("/billing/plans", { maxRedirects: 0 });
  expect(response.status()).toBe(307);
  expect(response.headers().location).toContain("/accept-terms?returnTo=%2Fbilling%2Fplans");

  // The account area (privacy, sign out) stays open
  await open(page, "/account");
  await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(0);

  // It does not pass without ticking the box
  await open(page, "/app");
  await page.getByRole("button", { name: "Accept and continue" }).click();
  await expect(page.getByText("You need to accept this to continue.")).toBeVisible();
  await page.getByLabel(/I accept the terms of service/).check();
  await page.getByRole("button", { name: "Accept and continue" }).click();
  await expect(page.getByRole("heading", { name: "Accept the terms to continue" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/app/);

  // The backend has it now, with the version it asked for
  const fresh = await sessionInCompany(real.api, owner.email, owner.password);
  const after = await real.api.checked("/me/context", { token: fresh });
  expect(dig(after.body, "data", "consents_missing")).toEqual([]);
  expect((await requiredConsents(real.api)).map((item) => item.type)).toContain("terms");
});
