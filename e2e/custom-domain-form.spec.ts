import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import { domains, domainsOn, tenancy } from "./domains";
import {
  THEMES,
  USERS,
  inLanguage,
  mockCalls,
  open,
  overflow,
  resetMock,
  signIn,
  useTheme,
} from "./helpers";

/**
 * "Your own domain" in the brand page (specs/110-saas-shapes-and-roles.md section 18): three steps, what is missing in
 * words, and never a word about certificates. The states come from `/__domain` of the mock.
 */

const DOMAIN = "app.studionorte.test";
const card = (page: Page) => page.getByTestId("domain-card");
const TECHNICAL = /https|ssl|tls|certificate|certificado|証明書|证书|caddy/i;

/** The words of the card, without the addresses (a link may start with `https://`). */
const words = async (page: Page) => (await card(page).innerText()).replace(/https?:\/\/\S+/g, "");

const write = async (page: Page, domain: string) => {
  await card(page).getByLabel("Write your domain", { exact: true }).fill(domain);
  await card(page).getByRole("button", { name: "Continue" }).click();
};

test.beforeEach(async ({ request }) => {
  await resetMock(request);
  await domainsOn(request);
});

test.describe("your own domain", () => {
  test("three steps: the domain, the two records and the check; then it says that it works", async ({
    page,
    request,
  }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await expect(card(page)).toHaveAttribute("data-screen", "write");
    expect(await words(page)).not.toMatch(TECHNICAL);

    // People paste the address of the browser: only the name is sent
    await write(page, ` https://${DOMAIN.toUpperCase()}/sign-in `);
    const records = card(page).getByTestId("domain-records");
    await expect(records.getByRole("row", { name: /CNAME/ })).toContainText(DOMAIN);
    await expect(records.getByRole("row", { name: /CNAME/ })).toContainText("app.example.com");
    await expect(records.getByRole("row", { name: /TXT/ })).toContainText(
      `_tenshi-verify.${DOMAIN}`,
    );
    await expect(
      records.getByRole("button", { name: "Copy the value of the TXT record" }),
    ).toBeVisible();
    expect(await words(page)).not.toMatch(TECHNICAL);

    // The records are not there yet: each one says so, and the step stays
    await card(page).getByRole("button", { name: "I created them" }).click();
    await expect(page.getByTestId("domain-result-TXT")).toContainText("Not there yet");
    await expect(page.getByTestId("domain-result-CNAME")).toContainText("Not there yet");
    expect(await words(page)).not.toMatch(TECHNICAL);

    // One has another value, and it is shown as it was found
    await domains(request, { dns: { name: DOMAIN, txt: "missing", cname: "different" } });
    await card(page).getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("domain-result-CNAME")).toContainText("shops.other-host.net");

    // Both are there: the card says one thing, with the link
    await domains(request, { dns: { name: DOMAIN, txt: "ok", cname: "ok" } });
    await card(page).getByRole("button", { name: "Check", exact: true }).click();
    await expect(page.getByTestId("domain-on")).toContainText(DOMAIN);
    await expect(card(page).getByRole("link", { name: DOMAIN })).toHaveAttribute(
      "href",
      `https://${DOMAIN}`,
    );
    expect(await words(page)).not.toMatch(TECHNICAL);
    // It is still so after opening the page again
    await open(page, "/org/brand");
    await expect(card(page)).toHaveAttribute("data-screen", "on");
  });

  test("each mistake has its own advice, and nothing is saved", async ({ page, request }) => {
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    for (const [typed, advice] of [
      ["studionorte.com", /Use a subdomain/],
      ["app.example.com", /belongs to this app/],
      ["crm.office.local", /reserved/],
      ["10.0.0.5", /IP address/],
      ["not a domain", /not a domain/],
    ] as const) {
      await write(page, typed);
      await expect(card(page).getByText(advice), typed).toBeVisible();
    }
    await expect(card(page)).toHaveAttribute("data-screen", "write");
    expect((await domains(request)).domains).toEqual({});
  });

  test("the domain of another company: taken when it proved it, with the record to prove it when not", async ({
    page,
    request,
  }) => {
    await domains(request, { id: "org-3", domain: "app.proved.test", status: "verified" });
    await domains(request, { id: "org-5", domain: DOMAIN, status: "pending" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await write(page, "app.proved.test");
    await expect(
      card(page).getByText("Another company already uses that domain.", { exact: true }),
    ).toBeVisible();
    await expect(card(page).getByTestId("domain-records")).toHaveCount(0);

    // Somebody wrote it first and never proved it: whoever owns it creates the record and saves it again
    await write(page, DOMAIN);
    await expect(card(page).getByText(/has not proved it/)).toBeVisible();
    const proof = card(page).getByTestId("domain-records");
    await expect(proof.getByRole("row", { name: /TXT/ })).toContainText("tenshi-verify=");
    await expect(proof.getByRole("row", { name: /CNAME/ })).toHaveCount(0);
    await domains(request, { dns: { name: DOMAIN, txt: "ok", cname: "missing" } });
    await card(page).getByRole("button", { name: "Save again" }).click();
    await expect(card(page)).toHaveAttribute("data-screen", "on");
    expect((await domains(request)).domains["org-5"]).toBeUndefined();
  });

  test("a domain that lost its record says what to do, and works again when it comes back", async ({
    page,
    request,
  }) => {
    await domains(request, { id: "org-1", domain: DOMAIN, status: "failed" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await expect(card(page)).toContainText(`Your app stopped opening at ${DOMAIN}`);
    await expect(card(page).getByTestId("domain-records")).toBeVisible();
    expect(await words(page)).not.toMatch(TECHNICAL);
    await domains(request, { dns: { name: DOMAIN, txt: "ok", cname: "ok" } });
    await card(page).getByRole("button", { name: "Check", exact: true }).click();
    await expect(card(page)).toHaveAttribute("data-screen", "on");
  });

  test("removing it asks first and says where the people sign in from now on", async ({
    page,
    request,
  }) => {
    await domains(request, { id: "org-1", domain: DOMAIN, status: "verified" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await card(page).getByRole("button", { name: "Remove the domain" }).click();
    const dialog = page.getByRole("alertdialog").or(page.getByRole("dialog"));
    await expect(dialog).toContainText("/o/acme-inc/sign-in");
    await expectNoViolations(page, "the question before removing the domain", true);
    await dialog.getByRole("button", { name: "Cancel" }).click();
    await expect(card(page)).toHaveAttribute("data-screen", "on");
    await card(page).getByRole("button", { name: "Remove the domain" }).click();
    await dialog.getByRole("button", { name: "Remove", exact: true }).click();
    await expect(page.getByText("Domain removed.").first()).toBeVisible();
    await expect(card(page)).toHaveAttribute("data-screen", "write");
    const calls = await mockCalls(request);
    expect(
      calls.some(
        (call) => call.method === "DELETE" && call.path === "/organization/branding/domain",
      ),
    ).toBe(true);
  });

  test("without the plan it offers another one, and without the switch it is not there", async ({
    page,
    request,
  }) => {
    await domains(request, { without: "org-1" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await expect(card(page)).toHaveAttribute("data-screen", "locked");
    await expect(card(page).getByRole("link", { name: "Change plan" })).toBeVisible();
    await domains(request, { enabled: false });
    await open(page, "/org/brand");
    await expect(page.getByTestId("brand-form")).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await tenancy(request, { branding: "basic" });
    await open(page, "/org/brand");
    await expect(card(page)).toHaveCount(0);
  });
});

test.describe("how it looks", () => {
  const SIZES = [
    { width: 1366, height: 900 },
    { width: 390, height: 844 },
  ];
  for (const theme of THEMES)
    for (const size of SIZES)
      test(`${theme} at ${String(size.width)}: the records fit and axe finds nothing`, async ({
        page,
        request,
      }) => {
        test.setTimeout(120_000);
        await page.setViewportSize(size);
        await useTheme(page, theme);
        await signIn(page, USERS.owner);
        for (const status of ["pending", "verified", "failed"]) {
          await domains(request, { id: "org-1", domain: DOMAIN, status });
          await open(page, "/org/brand");
          await expect(card(page)).toContainText(DOMAIN);
          expect(await overflow(page), status).toBe(0);
          await expectNoViolations(page, `own domain ${status}, ${theme} at ${String(size.width)}`);
        }
      });

  test("in Japanese at 390: the steps and the records", async ({ page, request }) => {
    await domains(request, { id: "org-1", domain: DOMAIN, status: "pending" });
    await signIn(page, USERS.owner);
    await open(page, "/org/brand");
    await inLanguage(page, "日本語", "ja");
    await page.setViewportSize({ width: 390, height: 844 });
    await expect(card(page)).toContainText("独自ドメイン");
    await expect(card(page).getByTestId("domain-records")).toBeVisible();
    expect(await words(page)).not.toMatch(TECHNICAL);
    expect(await overflow(page)).toBe(0);
    await expectNoViolations(page, "own domain in Japanese");
  });
});
