import { expect, test, type Page } from "@playwright/test";
import { expectNoViolations } from "./axe";
import {
  ACME,
  ACME_BRAND,
  DOMAIN_BROWSER,
  INITECH,
  NOBODY,
  at127,
  connectDomains,
  domains,
  handOver,
  joinSpace,
  signInAt,
  tenancy,
  untilOpen,
} from "./domains";
import { expectAccent, refusals, rgb } from "./brand-color";
import { E2E } from "./env";
import {
  THEMES,
  USERS,
  alerts,
  configureMock,
  mockCalls,
  open,
  overflow,
  refreshPrices,
  resetMock,
  signIn,
  submitSignIn,
  visible,
} from "./helpers";
import { logo } from "./picture";
import { needsLanguages } from "./project";

/**
 * A company opens the whole app at its own address (specs/020-security.md section 8 and specs/110-saas-shapes-and-roles.md
 * section 18). Acme is an agency whose brand is called "Studio Norte"; Initech is another company with its own domain.
 */

const OTHER = "omar.owner@example.com";
const CLIENT = "nora.nocompany@example.com";
const INVITED = "ivan.invited@example.com";
const INVITATION = "/accept-invitation/inv-good-token-abcdefghijkl";

test.skip(
  ({ browserName }) => browserName !== "chromium",
  "Only Chromium can be told where a name is without touching the hosts file",
);
test.use({ launchOptions: DOMAIN_BROWSER });

const switcher = (page: Page, company: string) => visible(page, "button", `Company: ${company}`);

/** Signs in at the domain of a company and waits to be working in `company`, without leaving the address. */
async function enter(page: Page, origin: string, email: string, company: string): Promise<void> {
  await signInAt(page, origin, email);
  await expect(switcher(page, company)).toBeVisible({ timeout: 15_000 });
  expect(new URL(page.url()).origin).toBe(origin);
}

const inColor = (page: Page, theme: (typeof THEMES)[number], origin: string = ACME.origin) =>
  page.context().addCookies([{ name: "tenshi_theme", value: theme, url: origin }]);

const speaking = (page: Page, locale: string, origin: string = ACME.origin) =>
  page.context().addCookies([{ name: "tenshi_locale", value: locale, url: origin }]);

test.beforeEach(async ({ request }) => {
  test.setTimeout(120_000);
  await resetMock(request);
  await connectDomains(request);
  await untilOpen(request);
});

test.describe("the address of a company", () => {
  test("the sign-in wears its brand and the address never changes: in, a form, and out", async ({
    page,
  }) => {
    await page.goto(ACME.origin);
    await expect(page).toHaveURL(`${ACME.origin}/sign-in`);
    await expect(page.getByTestId("branded-panel")).toContainText(ACME_BRAND.name);
    await expect(page).toHaveTitle(new RegExp(ACME_BRAND.name));
    await expect(page.getByRole("link", { name: /pricing/i })).toHaveCount(0);
    await expect(page.getByText(/powered by/i)).toHaveCount(0);
    // It has no logo yet: the first letter of its name, never the mark of the SaaS
    await expect(page.getByTestId("branded-logo")).toHaveAttribute("src", "/brand/icon");
    // No provider: they send people back only to the main address
    await expect(page.getByRole("link", { name: /Google|GitHub/ })).toHaveCount(0);

    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");

    // A form (a Server Action) and a file (a route of the web): both check where the request comes from
    await open(page, `${ACME.origin}/org/brand`);
    await page.getByLabel("Display name", { exact: true }).fill("Studio Norte Plus");
    await page.getByRole("button", { name: "Save brand" }).click();
    await expect(page.getByText("Brand saved.").first()).toBeVisible();
    const sent = page.waitForResponse((answer) => answer.url().endsWith("/org/brand/logo"));
    await page.getByTestId("logo-input").setInputFiles(logo());
    expect((await sent).status()).toBe(200);
    await expect(page.getByTestId("logo-current")).toBeVisible();

    await visible(page, "button", "Menu of Olga Owner").click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(`${ACME.origin}/sign-in`);
    expect((await page.goto(`${ACME.origin}/app`))?.url()).toContain(`${ACME.origin}/sign-in`);
  });

  test("its color is right at once: signing in, inside and after signing out", async ({ page }) => {
    const refused = refusals(page);
    // On the light theme the color is worn as it is
    await page.emulateMedia({ colorScheme: "light" });
    await page.goto(`${ACME.origin}/sign-in`);
    await expectAccent(page, rgb(ACME_BRAND.accent));
    await submitSignIn(page, USERS.owner);
    await expect(switcher(page, "Acme Inc.")).toBeVisible({ timeout: 15_000 });
    await expectAccent(page, rgb(ACME_BRAND.accent));
    await visible(page, "button", "Menu of Olga Owner").click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(page).toHaveURL(`${ACME.origin}/sign-in`);
    await expect(page.getByTestId("branded-panel")).toBeVisible();
    await expectAccent(page, rgb(ACME_BRAND.accent));
    expect(refused).toEqual([]);
  });

  test("its tabs tell each other, and the ones of the main address are apart", async ({ page }) => {
    const changed = page.getByRole("alertdialog");
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    await open(page, `${ACME.origin}/org/members`);
    // At the main address the same person goes to another company: it is another session
    const main = await page.context().newPage();
    await enter(main, E2E.webOrigin, USERS.owner, "Acme Inc.");
    await switcher(main, "Acme Inc.").click();
    await main.getByRole("menuitemradio", { name: /Globex/ }).click();
    await expect(switcher(main, "Globex")).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("focus")));
    await page.waitForLoadState("networkidle");
    await expect(changed).toHaveCount(0);
    // At the same address the session is one
    const other = await page.context().newPage();
    await open(other, `${ACME.origin}/app`);
    await visible(other, "button", "Menu of Olga Owner").click();
    await other.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await expect(other).toHaveURL(`${ACME.origin}/sign-in`);
    await expect(changed).toContainText("Your session was closed");
  });

  test("when the backend cannot say whose it is, the page says try again and answers 503", async ({
    page,
    request,
  }) => {
    await configureMock(request, { down: true });
    const answer = await page.goto(NOBODY.origin);
    expect(answer?.status()).toBe(503);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expectNoViolations(page, "an address nobody can tell whose it is");
    await configureMock(request, { down: false });
    await untilOpen(request);
    await page.getByRole("link", { name: "Try again" }).click();
    await expect(page.getByRole("heading", { level: 1 })).not.toHaveText("");
    expect((await page.reload())?.status()).toBe(404);
  });

  test("the switcher only has the companies that open there, and nobody creates one", async ({
    page,
  }) => {
    // Olga also owns Globex: here it does not exist
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    await switcher(page, "Acme Inc.").click();
    await expect(page.getByText("Globex")).toHaveCount(0);
    await expect(page.getByRole("menuitem", { name: /Create/ })).toHaveCount(0);
    await page.keyboard.press("Escape");
    await open(page, `${ACME.origin}/account/companies`);
    await expect(page.locator("main")).toContainText("Acme Inc.");
    await expect(page.locator("main")).not.toContainText("Globex");
  });

  test("somebody of another company does not enter, and reads why", async ({ page, request }) => {
    await signInAt(page, ACME.origin, OTHER);
    await expect(page).toHaveURL(`${ACME.origin}/sign-in?access=none`);
    await expect(
      page.getByText(
        `Your account has no access to ${ACME_BRAND.name}. Ask them for an invitation. If they already sent you one, open the link in that email.`,
      ),
    ).toBeVisible();
    // No session stays behind, here or in the backend
    expect((await page.context().cookies()).some((cookie) => /session/.test(cookie.name))).toBe(
      false,
    );
    const calls = await mockCalls(request);
    expect(calls.some((call) => call.path === "/auth/logout")).toBe(true);
    // The same account enters at the domain of its own company
    await enter(page, INITECH.origin, OTHER, "Initech");
  });

  test("the pages of the SaaS answer 404 there", async ({ page, request }) => {
    for (const path of [
      "/pricing",
      "/terms",
      "/privacy",
      "/platform",
      "/platform/companies",
      "/o/acme-inc/sign-in",
      "/oauth/google/start",
      "/PLATFORM",
    ])
      expect(
        (await at127(request, "GET", path, { host: ACME.host })).status(),
        `${path} without a session`,
      ).toBe(404);
    // Not even for whoever runs the SaaS: their account has no company here
    await signInAt(page, ACME.origin, USERS.superAdmin);
    await expect(page).toHaveURL(`${ACME.origin}/sign-in?access=none`);
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    expect((await page.goto(`${ACME.origin}/platform`))?.status()).toBe(404);
    expect((await page.goto(`${ACME.origin}/pricing`))?.status()).toBe(404);
  });

  test("an invitation is accepted there from the link to the app", async ({ page }) => {
    await page.goto(`${ACME.origin}${INVITATION}`);
    await expect(page).toHaveURL(`${ACME.origin}/welcome`);
    await page
      .getByRole("link", { name: /Sign in/ })
      .first()
      .click();
    await expect(page).toHaveURL(new RegExp(`^${ACME.origin}/sign-in`));
    await submitSignIn(page, INVITED);
    await expect(page).toHaveURL(`${ACME.origin}/welcome`);
    // Only the invitation of this company: Initech also invited him, and here nobody says so
    await expect(page.getByTestId("my-invitation")).toHaveCount(1);
    await expect(page.getByText("Initech")).toHaveCount(0);
    await page.getByRole("button", { name: "Join Acme Inc." }).click();
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
    expect(new URL(page.url()).origin).toBe(ACME.origin);
  });

  test("a payment made there comes back there, with the session still open", async ({
    page,
    request,
  }) => {
    const billing = async (data: Record<string, unknown> = {}) =>
      (await (await request.post(`${E2E.mockUrl}/__billing`, { data })).json()) as {
        payments: { back: string; status: string }[];
      };
    await billing({ sub: "none", trialAvailable: false, providers: "fake", pollsToSucceed: 1 });
    await refreshPrices(page);
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    await open(page, `${ACME.origin}/billing/checkout?kind=buy&plan=agency&price=3`);
    await page.getByTestId("test-cards").getByRole("combobox").click();
    await page
      .getByRole("option", { name: "Card that asks for confirmation (3-D Secure)" })
      .click();
    await page.getByTestId("checkout-pay").click();
    // The page of the provider is another site, and it sends the person back to where their session is
    await expect(page.getByRole("heading", { name: /3-D Secure/ })).toBeVisible();
    expect(new URL(page.url()).origin).not.toBe(ACME.origin);
    await page.getByRole("button", { name: "Approve" }).click();
    await expect(page.getByTestId("return-status")).toHaveAttribute("data-view", "success", {
      timeout: 20_000,
    });
    expect(page.url()).toContain(`${ACME.origin}/billing/return?payment=`);
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
    expect((await billing()).payments).toMatchObject([{ back: ACME.origin, status: "succeeded" }]);
  });

  test("removing the domain from the domain itself goes on at the main address, and nothing opens there", async ({
    page,
  }) => {
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    await open(page, `${ACME.origin}/org/brand`);
    await page.getByRole("button", { name: "Remove the domain" }).click();
    await page
      .getByRole("alertdialog")
      .or(page.getByRole("dialog"))
      .getByRole("button", { name: "Remove", exact: true })
      .click();
    await expect(page).toHaveURL(`${E2E.webOrigin}/sign-in`);
    // At once: this web does not go on with what it remembered
    expect((await page.goto(`${ACME.origin}/app`))?.status()).toBe(404);
    const cookies = await page.context().cookies(ACME.origin);
    expect(cookies.some((cookie) => /session/.test(cookie.name))).toBe(false);
  });

  test("an address that belongs to nobody says that it is not ready, and nothing else", async ({
    page,
    request,
  }) => {
    for (const path of ["/", "/sign-in", "/app", "/pricing"]) {
      const answer = await page.goto(`${NOBODY.origin}${path}`);
      expect(answer?.status(), path).toBe(404);
      expect(new URL(page.url()).host, path).toBe(new URL(NOBODY.origin).host);
      await expect(
        page.getByRole("heading", { name: "This address is not ready yet" }),
      ).toBeVisible();
    }
    await expect(page.getByText("Tenshi")).toHaveCount(0);
    await expectNoViolations(page, "an address of nobody");
    // A domain that is written and not proved answers the same
    await domains(request, { id: "org-5", domain: "app.hooli.test", status: "pending" });
    const pending = await at127(request, "GET", "/sign-in", { host: "app.hooli.test" });
    const nobody = await at127(request, "GET", "/sign-in", { host: NOBODY.host });
    expect(pending.status()).toBe(404);
    expect(nobody.status()).toBe(404);
  });

  test("the main address stays the same while there are own domains", async ({ page }) => {
    await page.goto("/sign-in");
    await expect(page.getByText(ACME_BRAND.name)).toHaveCount(0);
    expect((await page.goto("/pricing"))?.status()).toBe(200);
    await signIn(page, USERS.owner);
    await switcher(page, "Acme Inc.").click();
    await expect(page.getByText("Globex").first()).toBeVisible();
  });
});

test.describe("each address has its own session", () => {
  test("a session opens only where it was started, with cookies of that name alone", async ({
    page,
  }) => {
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    const cookies = await page.context().cookies();
    expect(cookies.length).toBeGreaterThan(0);
    // No leading dot: a cookie of the name itself, never of the names below or beside it
    for (const cookie of cookies) expect(cookie.domain, cookie.name).toBe(ACME.host);
    await page.goto(`${E2E.webOrigin}/app`);
    await expect(page).toHaveURL(/localhost:\d+\/sign-in/);
    await page.goto(`${INITECH.origin}/app`);
    await expect(page).toHaveURL(new RegExp(`^${INITECH.origin}/sign-in`));
    // The visits to the other two took nothing from the first one
    await page.goto(`${ACME.origin}/app`);
    await expect(switcher(page, "Acme Inc.")).toBeVisible();
  });

  test("a cookie carried by hand to another address opens nothing there", async ({
    page,
    request,
  }) => {
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    const header = (await page.context().cookies())
      .map((cookie) => `${cookie.name}=${cookie.value}`)
      .join("; ");
    const answer = await at127(request, "GET", "/app", { host: INITECH.host, cookie: header });
    const first = answer.headers().location ?? "";
    expect(answer.status(), first).toBe(307);
    expect(first).toContain("/site-access");
    const landed = await at127(request, "GET", "/site-access", {
      host: INITECH.host,
      cookie: header,
    });
    expect(landed.headers().location).toContain("/sign-in?access=none");
  });

  test("one address cannot send a form or a file to another one", async ({ page, request }) => {
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    await open(page, `${ACME.origin}/org/brand`);
    // The request that saves the brand, kept to be sent again from other places: not one of those that only read (the
    // notices, the credits), which a page also sends by itself
    const real = page.waitForRequest(
      (call) =>
        call.method() === "POST" &&
        call.headers()["next-action"] !== undefined &&
        (call.postDataBuffer()?.length ?? 0) > 100,
    );
    await page.getByRole("button", { name: "Save brand" }).click();
    const sent = await real;
    await expect(page.getByText("Brand saved.").first()).toBeVisible();
    const cookie = (await page.context().cookies())
      .map((item) => `${item.name}=${item.value}`)
      .join("; ");
    const all = await sent.allHeaders();
    const replay = async (host: string, origin: string) => {
      const before = (await mockCalls(request)).length;
      const answer = await at127(
        request,
        "POST",
        "/org/brand",
        {
          host,
          origin,
          cookie,
          "next-action": all["next-action"] ?? "",
          // Whoever copies a request copies this too: the refusals below are only about where it comes from
          "x-tenshi-drawn-for": all["x-tenshi-drawn-for"] ?? "",
          "content-type": all["content-type"] ?? "",
          accept: "text/x-component",
        },
        sent.postDataBuffer() ?? "",
      );
      const writes = (await mockCalls(request))
        .slice(before)
        .filter((call) => call.method === "PUT" || call.method === "POST");
      return { status: answer.status(), writes: writes.length };
    };
    const mainHost = new URL(E2E.webOrigin).host;
    const acmeHost = new URL(ACME.origin).host;
    const initechHost = new URL(INITECH.origin).host;
    // From the domain of Acme to the main address and to another company, and the other way round: nothing is written
    for (const [host, origin] of [
      [mainHost, ACME.origin],
      [initechHost, ACME.origin],
      [acmeHost, INITECH.origin],
      [acmeHost, E2E.webOrigin],
      [acmeHost, "https://evil.example"],
      [acmeHost, "null"],
    ] as const) {
      const result = await replay(host, origin);
      expect(result.status, `${origin} to ${host}`).toBeGreaterThanOrEqual(400);
      expect(result.writes, `${origin} to ${host}`).toBe(0);
    }
    // The same request from its own page is accepted, so the refusals above are about where it comes from
    const good = await replay(acmeHost, ACME.origin);
    expect(good.status).toBe(200);
    expect(good.writes).toBeGreaterThan(0);

    // The routes of the web that receive files
    const file = (host: string, origin: string) =>
      at127(
        request,
        "POST",
        "/org/brand/logo",
        {
          host,
          origin,
          cookie,
          "sec-fetch-site": "same-origin",
          "x-tenshi-drawn-for": all["x-tenshi-drawn-for"] ?? "",
          "content-type": "text/plain",
        },
        "x",
      );
    expect((await file(mainHost, ACME.origin)).status()).toBe(403);
    expect((await file(initechHost, ACME.origin)).status()).toBe(403);
    expect((await file(acmeHost, E2E.webOrigin)).status()).toBe(403);
    expect((await file(acmeHost, ACME.origin)).status()).not.toBe(403);
  });

  test("a redirect never leaves the address it was asked at", async ({ page, request }) => {
    for (const host of [ACME.host, INITECH.host]) {
      const answer = await at127(request, "GET", "/app", { host });
      expect(answer.status()).toBe(307);
      const target = new URL(answer.headers().location ?? "", `http://${host}:${E2E.webPort}`);
      expect(target.hostname, host).toBe(host);
      expect(target.pathname).toBe("/sign-in");
    }
    // Where a person was going is kept only when it is a path of this app
    for (const target of ["https://evil.example/x", `${INITECH.origin}/app`, "//evil.example/x"]) {
      await page.context().clearCookies();
      await page.goto(`${ACME.origin}/sign-in?returnTo=${encodeURIComponent(target)}`);
      await submitSignIn(page, USERS.owner);
      await expect(switcher(page, "Acme Inc.")).toBeVisible({ timeout: 15_000 });
      expect(new URL(page.url()).origin, target).toBe(ACME.origin);
      await page.waitForLoadState("networkidle");
    }
  });
});

test.describe("the padlock of a domain", () => {
  test("is allowed for a connected domain and for no other name", async ({ request }) => {
    const ask = async (query: string) => {
      const answer = await request.get(`${E2E.webOrigin}/api/tls/allowed${query}`);
      expect(await answer.text()).toBe("");
      return answer.status();
    };
    expect(await ask(`?domain=${ACME.host}`)).toBe(200);
    expect(await ask(`?domain=${NOBODY.host}`)).toBe(404);
    expect(await ask("?domain=")).toBe(404);
    expect(await ask("")).toBe(404);
    expect(await ask("?domain=https://evil.example/")).toBe(404);
  });
});

test.describe("the people of a client of the agency", () => {
  test("a client signs in at the domain of its agency, sees its company, and nothing names the agency", async ({
    page,
    request,
  }) => {
    await tenancy(request, { sub_accounts: true });
    await joinSpace(request, CLIENT, "Bella Bakery");
    // The account also works in a company that is not of this agency: here it is not there
    await request.post(`${E2E.mockUrl}/__member`, {
      data: { email: CLIENT, id: INITECH.id, role: "member" },
    });
    const seen: { url: string; text: string }[] = [];
    const reading: Promise<void>[] = [];
    page.on("response", (answer) => {
      if (!/html|json|x-component|javascript/.test(answer.headers()["content-type"] ?? "")) return;
      reading.push(
        answer.text().then(
          (text) => {
            seen.push({ url: answer.url(), text });
          },
          () => undefined,
        ),
      );
    });
    await enter(page, ACME.origin, CLIENT, "Bella Bakery");
    // The brand is the one of the agency, and that is all that is seen of it
    await expect(page.locator("aside").getByText(ACME_BRAND.name).first()).toBeVisible();
    for (const path of [
      "/app",
      "/account",
      "/account/companies",
      "/org/settings",
      "/org/members",
      "/org/brand",
      "/billing",
      "/notifications",
    ]) {
      await open(page, `${ACME.origin}${path}`);
      const text = await page.locator("body").innerText();
      for (const name of ["Acme", "Initech"])
        expect(text, `${name} at ${path}`).not.toContain(name);
    }
    await Promise.all(reading);
    expect(seen.length).toBeGreaterThan(5);
    for (const { url, text } of seen)
      for (const trace of ["Acme Inc.", "org-1", "Initech", "org-3"])
        expect(text.includes(trace), `${trace} in ${url}`).toBe(false);
  });

  // A page and a button find it out in different ways: the redirect of a Server Action is first asked by the server itself
  for (const step of ["page", "button"] as const)
    test(`a client space that its agency handed over does not open there any more (a ${step})`, async ({
      page,
      request,
    }) => {
      await tenancy(request, { sub_accounts: true });
      await joinSpace(request, CLIENT, "Bella Bakery");
      await enter(page, ACME.origin, CLIENT, "Bella Bakery");
      await open(page, `${ACME.origin}/org/settings`);
      await handOver(request, "Bella Bakery", CLIENT);
      // The next step already knows: the session is closed here, and the person reads why
      if (step === "page") await page.goto(`${ACME.origin}/app`);
      else {
        await page.getByLabel("Company name", { exact: true }).fill("Bella Bakery 2");
        await page.getByRole("button", { name: "Save", exact: true }).click();
      }
      await expect(page).toHaveURL(`${ACME.origin}/sign-in?access=none`);
      await expect(page.getByText(/has no access to Studio Norte/)).toBeVisible();
      // At the main address the company is theirs, as always, with its old name: nothing was written
      await signIn(page, CLIENT);
      await expect(switcher(page, "Bella Bakery")).toBeVisible();
    });

  test("the team of the agency enters its clients from its own domain", async ({
    page,
    request,
  }) => {
    await tenancy(request, { sub_accounts: true });
    await enter(page, ACME.origin, USERS.owner, "Acme Inc.");
    await open(page, `${ACME.origin}/org/team-access`);
    const row = page.getByTestId("rule-owner");
    await row.getByRole("combobox", { name: /Role in the spaces/ }).click();
    await page.getByRole("option", { name: "Manager" }).click();
    await row.getByRole("combobox", { name: /Where/ }).click();
    await page.getByRole("option", { name: "All clients" }).click();
    await row.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Rule saved.").first()).toBeVisible();
    await open(page, `${ACME.origin}/org/clients`);
    await page
      .getByRole("row", { name: /Bella Bakery/ })
      .and(page.locator(":visible"))
      .getByRole("button", { name: /actions/i })
      .click();
    await page.getByRole("menuitem", { name: "Enter" }).click();
    await expect(page.getByTestId("agency-strip")).toContainText("Bella Bakery");
    expect(new URL(page.url()).origin).toBe(ACME.origin);
    await open(page, `${ACME.origin}/org/members`);
    await expect(switcher(page, "Bella Bakery")).toBeVisible();
  });
});

test.describe("how it looks", () => {
  const SIZES = [
    { width: 1366, height: 900 },
    { width: 390, height: 844 },
  ];
  for (const theme of THEMES)
    for (const size of SIZES)
      test(`${theme} at ${String(size.width)}: nothing overflows and axe finds nothing`, async ({
        page,
      }) => {
        await page.setViewportSize(size);
        await inColor(page, theme);
        await page.goto(`${ACME.origin}/sign-in?access=none`);
        await expect(page.getByText(/has no access to Studio Norte/)).toBeVisible();
        await expect(page.locator("html")).toHaveAttribute("data-theme", theme);
        expect(await overflow(page)).toBe(0);
        await expectNoViolations(page, `sign-in of the domain, ${theme} at ${String(size.width)}`);
        await page.goto(`${ACME.origin}${INVITATION}`);
        await expect(page).toHaveURL(`${ACME.origin}/welcome`);
        expect(await overflow(page)).toBe(0);
        await expectNoViolations(page, `invitation at the domain, ${theme}`);
      });

  test("in Japanese: the sign-in, the refusal and the address of nobody", async ({ page }) => {
    needsLanguages("ja");
    await page.setViewportSize({ width: 390, height: 844 });
    await speaking(page, "ja");
    await page.goto(`${ACME.origin}/sign-in?access=none`);
    await expect(page.locator("html")).toHaveAttribute("lang", "ja");
    await expect(page.locator("main")).toContainText(ACME_BRAND.name);
    await expect(alerts(page).or(page.getByRole("status")).first()).toBeVisible();
    expect(await overflow(page)).toBe(0);
    await speaking(page, "ja", NOBODY.origin);
    await page.goto(`${NOBODY.origin}/`);
    await expect(
      page.getByRole("heading", { name: "このアドレスはまだ準備できていません" }),
    ).toBeVisible();
    expect(await overflow(page)).toBe(0);
  });
});
