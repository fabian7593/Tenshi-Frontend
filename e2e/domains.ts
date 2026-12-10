import { expect, type APIRequestContext, type APIResponse, type Page } from "@playwright/test";
import { E2E } from "./env";
import { USERS, submitSignIn } from "./helpers";
import { TEST_PASSWORD } from "./mock-backend/users";

/**
 * The own domain of a company in the end-to-end tests. The names end in `.test` (a name nobody can own) and only the
 * browser of the test knows where they are (`--host-resolver-rules`): the `hosts` file of the machine is never touched.
 */

const at = (host: string) => `http://${host}:${E2E.webPort}`;

/** The domain of Acme, the agency of the tests. */
export const ACME = {
  id: "org-1",
  host: "app.acme-agency.test",
  origin: at("app.acme-agency.test"),
};
/** The domain of Initech, a company that has nothing to do with Acme. */
export const INITECH = { id: "org-3", host: "app.initech.test", origin: at("app.initech.test") };
/** A name that points here and belongs to nobody. */
export const NOBODY = { host: "app.nobody.test", origin: at("app.nobody.test") };

/** What visitors read: not the name of the company, so a test can tell the brand from the rest. */
export const ACME_BRAND = { name: "Studio Norte", accent: "#0f766e" };

/**
 * The browser of these tests. A real domain of a company is always served over https; here it is plain http, and a browser
 * only says where a request comes from (`Sec-Fetch-Site`) on an address it can trust, so both names are declared so. It
 * takes the whole Chromium: the small one that Playwright uses by default does not read that option.
 */
export const DOMAIN_BROWSER = {
  channel: "chromium",
  args: [
    "--host-resolver-rules=MAP *.test 127.0.0.1",
    `--unsafely-treat-insecure-origin-as-secure=${ACME.origin},${INITECH.origin}`,
  ],
};

export const tenancy = (request: APIRequestContext, data: Record<string, unknown>) =>
  request.post(`${E2E.mockUrl}/__tenancy`, { data });

interface DomainControl {
  domains: Record<string, { name: string; status: string } | undefined>;
  spaces: { id: string; name: string; agencyId: string }[];
}

/** The state of the domains in the mock (`e2e/mock-backend/domains.ts`). */
export async function domains(
  request: APIRequestContext,
  data: Record<string, unknown> = {},
): Promise<DomainControl> {
  const answer = await request.post(`${E2E.mockUrl}/__domain`, { data });
  return (await answer.json()) as DomainControl;
}

/** The switches of a SaaS that sells own domains: the white label, the domains and nothing connected yet. */
export async function domainsOn(request: APIRequestContext): Promise<void> {
  await tenancy(request, { branding: "white_label" });
  await domains(request, { enabled: true });
}

/** A change the owner of Acme and Globex makes from somewhere else, straight in the backend (in Acme when nobody says). */
async function asOwner(
  request: APIRequestContext,
  method: "PUT" | "POST",
  path: string,
  data: Record<string, unknown>,
  company = ACME.id,
): Promise<void> {
  const signed = await request.post(`${E2E.mockUrl}/auth/login`, {
    headers: { "x-api-key": E2E.apiKey },
    data: { email: USERS.owner, password: TEST_PASSWORD },
  });
  let token = await tokenOf(signed);
  if (company !== ACME.id)
    token = await tokenOf(
      await request.post(`${E2E.mockUrl}/me/organization`, {
        headers: { "x-api-key": E2E.apiKey, authorization: `Bearer ${token}` },
        data: { organization_id: company },
      }),
    );
  const done = await request.fetch(`${E2E.mockUrl}${path}`, {
    method,
    headers: { "x-api-key": E2E.apiKey, authorization: `Bearer ${token}` },
    data,
  });
  expect(done.status(), path).toBe(200);
}

const tokenOf = async (answer: APIResponse): Promise<string> =>
  ((await answer.json()) as { data: { access_token: string } }).data.access_token;

/** Saves the brand of a company of the owner of the tests. */
export const brandCompany = (
  request: APIRequestContext,
  company: string,
  brand: { name: string; accent: string | null },
) =>
  asOwner(
    request,
    "PUT",
    "/organization/branding",
    { display_name: brand.name, accent_color: brand.accent, hide_powered_by: true },
    company,
  );

/** The agency hands a client space over to one of its people: from then on it is a company of its own. */
export async function handOver(
  request: APIRequestContext,
  space: string,
  email: string,
): Promise<void> {
  const { spaces } = await domains(request);
  const id = spaces.find((item) => item.name === space)?.id ?? "";
  await asOwner(request, "POST", `/organization/clients/${id}/transfer`, { email, confirm: space });
}

/** Acme (with its brand) and Initech open at their own domains. */
export async function connectDomains(request: APIRequestContext): Promise<void> {
  await domainsOn(request);
  await brandCompany(request, ACME.id, ACME_BRAND);
  await domains(request, { id: ACME.id, domain: ACME.host, status: "verified" });
  await domains(request, { id: INITECH.id, domain: INITECH.host, status: "verified" });
}

/**
 * Waits until the web knows the two domains: it remembers for a few seconds that a name belonged to nobody, or that the
 * switch was off. Once they are known, the rest of the file does not wait.
 */
export async function untilOpen(request: APIRequestContext): Promise<void> {
  for (const { host } of [ACME, INITECH])
    await expect
      .poll(async () => (await at127(request, "GET", "/sign-in", { host })).status(), {
        timeout: 45_000,
        intervals: [500],
      })
      .toBe(200);
}

/** A request without a browser: it goes to this machine and says the name it wants, as any visitor could. */
export const at127 = (
  request: APIRequestContext,
  method: "GET" | "POST",
  path: string,
  headers: Record<string, string>,
  data?: string | Buffer,
) =>
  request.fetch(`http://127.0.0.1:${E2E.webPort}${path}`, {
    method,
    headers,
    data,
    maxRedirects: 0,
  });

/** Signs in at the domain of a company (English interface). */
export async function signInAt(page: Page, origin: string, email: string): Promise<void> {
  await page.goto(`${origin}/sign-in`);
  await submitSignIn(page, email);
}

/** Puts a person in a client space of the agency. */
export async function joinSpace(
  request: APIRequestContext,
  email: string,
  space: string,
  role = "owner",
): Promise<void> {
  const { spaces } = await domains(request);
  const id = spaces.find((item) => item.name === space)?.id;
  const done = await request.post(`${E2E.mockUrl}/__member`, { data: { email, id, role } });
  expect(done.status()).toBe(200);
}
