import { dig } from "./api";
import { expect, test } from "./fixtures";

/** The first file of the run: the backend and the web are up, and the public answers of the backend fit the contract. */
test("the backend answers its health and the public routes fit the contract", async ({ real }) => {
  const { apiUrl } = real.settings;
  expect((await fetch(`${apiUrl}/health`)).status).toBe(200);
  const ready = await fetch(`${apiUrl}/ready`);
  expect(ready.status).toBe(200);

  // What a visitor can read with only the API key
  const capabilities = await real.api.checked("/app/capabilities");
  expect(dig(capabilities.body, "data", "tenancy")).toBe("multi");
  expect(dig(capabilities.body, "data", "billing")).not.toBeNull();
  const plans = await real.api.checked("/plans");
  const providers = dig(plans.body, "data", "payment_providers");
  expect(JSON.stringify(providers)).toContain('"fake"');
  await real.api.checked("/auth/password-policy");
});

test("the web is up, answers JSON on its health route and draws the price page", async ({
  page,
  real,
}) => {
  const health = await page.request.get("/api/health");
  expect(health.status()).toBe(200);
  expect(health.headers()["content-type"]).toContain("json");
  expect(await health.json()).toBeTruthy();

  const response = await page.goto("/pricing");
  expect(response?.status()).toBe(200);
  await expect(page.getByRole("heading", { name: "Plans and prices", level: 1 })).toBeVisible();
  // The web never shows the address of the backend or the key to the browser (the guard of every test checks it too)
  const html = await page.content();
  expect(html).not.toContain(real.settings.apiKey);
  expect(html).not.toContain(real.settings.apiUrl);
});
