import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createOwner, subscribe } from "./accounts";
import { dig } from "./api";
import { loadRealSetup } from "./config";
import { expect, test } from "./fixtures";
import { BrowserGuard } from "./guard";
import { sessionIn, tail } from "./journey";
import { archivePlan, createPlan } from "./platform";
import { open, signIn, submitSignIn, visible } from "./ui";

/**
 * A company opens the app at its own address: it writes the domain, creates the two records, the backend proves them and
 * from then on the address wears its brand and only opens that company. The name is under `example.com`, which belongs to
 * nobody: the backend reads its records from a file (`dns-preload.cjs`) and only the browser of this test knows where
 * the name is. The machine and the real DNS are not touched.
 */
const setup = loadRealSetup();
const HOST = `app-${tail()}.example.com`;
const ORIGIN = `http://${HOST}:${setup.ready ? setup.webPort : 0}`;

// The whole Chromium: the small one does not read the second option (a real domain is always served over https)
test.use({
  launchOptions: {
    channel: "chromium",
    args: [
      "--host-resolver-rules=MAP *.example.com 127.0.0.1",
      `--unsafely-treat-insecure-origin-as-secure=${ORIGIN}`,
    ],
  },
});

test("a company proves its domain, and there it finds its brand and only its company", async ({
  page,
  browser,
  real,
}) => {
  test.setTimeout(180_000);
  const { api, settings } = real;
  const plan = await createPlan(real, {
    label: "domain",
    prices: [{ amount: 9900, interval: "month" }],
    features: ["branding", "white_label", "custom_domain"],
  });
  const end = tail();
  const owner = await createOwner(real, `Domain Co ${end}`);
  await subscribe(api, owner, { code: plan.code, priceId: plan.priceIds[0] ?? 0 });
  const token = await sessionIn(api, owner.email, owner.orgId);
  const brand = `Studio ${end}`;
  const branded = await api.call("/organization/branding", {
    method: "PUT",
    token,
    body: { display_name: brand, accent_color: "#0f766e", hide_powered_by: true },
  });
  expect(branded.status).toBe(200);
  // The same person has another company, which must not exist at that address
  const { access } = await api.signIn(owner.email, owner.password);
  const elsewhere = `Elsewhere ${end}`;
  const another = await api.call("/organization/add", {
    method: "POST",
    token: access,
    body: { name: elsewhere },
  });
  expect(another.status).toBe(200);

  try {
    // The domain is written on the screen, and before the records exist the check says that they are missing
    await signIn(page, owner.email, owner.password);
    const switcher = visible(page, "button", `Company: ${owner.companyName}`);
    const wrong = visible(page, "button", `Company: ${elsewhere}`);
    await expect(switcher.or(wrong)).toBeVisible();
    if ((await wrong.count()) > 0) {
      await wrong.click();
      await page.getByRole("menuitemradio", { name: new RegExp(owner.companyName) }).click();
      await expect(switcher).toBeVisible();
    }
    await open(page, "/org/brand");
    const card = page.getByTestId("domain-card");
    await card.getByLabel("Write your domain").fill(`https://${HOST}/`);
    await card.getByRole("button", { name: "Continue" }).click();
    await expect(card.getByTestId("domain-records")).toContainText(`_tenshi-verify.${HOST}`);
    await card.getByRole("button", { name: "I created them" }).click();
    await expect(page.getByTestId("domain-result-TXT")).toContainText("Not there yet");

    // The company creates the two records it was told, and the backend proves them
    const view = await api.checked("/organization/branding", { token });
    const records = dig(view.body, "data", "custom_domain", "records") as {
      type: string;
      name: string;
      value: string;
    }[];
    mkdirSync(settings.outboxDir, { recursive: true });
    writeFileSync(
      path.join(settings.outboxDir, "dns-records.json"),
      JSON.stringify(Object.fromEntries(records.map((r) => [`${r.type} ${r.name}`, [r.value]]))),
    );
    await card.getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("domain-on")).toContainText(HOST);

    // The web may remember for some seconds that the name belonged to nobody
    await expect
      .poll(
        async () => {
          const answer = await page.request.get(`http://127.0.0.1:${settings.webPort}/sign-in`, {
            headers: { host: HOST },
            maxRedirects: 0,
          });
          return answer.status();
        },
        { timeout: 60_000 },
      )
      .toBe(200);

    // At the address of the company: its brand, its sign-in, and only that company
    const guard = new BrowserGuard(ORIGIN, { apiKey: settings.apiKey, apiUrl: settings.apiUrl });
    const context = await browser.newContext();
    guard.watch(context);
    const there = await context.newPage();
    await there.goto(ORIGIN);
    await expect(there).toHaveURL(`${ORIGIN}/sign-in`);
    await expect(there.getByTestId("branded-panel")).toContainText(brand);
    await submitSignIn(there, owner.email, owner.password);
    const inside = visible(there, "button", `Company: ${owner.companyName}`);
    await expect(inside).toBeVisible();
    expect(new URL(there.url()).origin).toBe(ORIGIN);
    await inside.click();
    await expect(there.getByText(elsewhere)).toHaveCount(0);
    await there.keyboard.press("Escape");
    await open(there, `${ORIGIN}/account/companies`);
    await expect(there.locator("main")).toContainText(owner.companyName);
    await expect(there.locator("main")).not.toContainText(elsewhere);

    // Somebody of another company does not enter, and no session stays behind
    const outsider = await createOwner(real, `Outsider ${end}`);
    await context.clearCookies();
    await there.goto(`${ORIGIN}/sign-in`);
    await submitSignIn(there, outsider.email, outsider.password);
    await expect(there).toHaveURL(`${ORIGIN}/sign-in?access=none`);
    await expect(there.getByText(`Your account has no access to ${brand}.`)).toBeVisible();
    expect((await context.cookies()).some((cookie) => /session/.test(cookie.name))).toBe(false);
    await context.close();
    await guard.assertClean();
  } finally {
    await api.call("/organization/branding/domain", {
      method: "DELETE",
      token: await sessionIn(api, owner.email, owner.orgId),
    });
    await archivePlan(real, plan);
  }
});
