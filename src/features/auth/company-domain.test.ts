import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext } from "../../../test/helpers";

/**
 * What the own domain of a company does not offer, decided on the server: the providers, an account without an
 * invitation, and a company of one's own. The screens hide them; these are the closed doors behind.
 */

const here = vi.hoisted((): { site: unknown; invitation: string | null } => ({
  site: null,
  invitation: null,
}));
const request = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(new Headers()) }));
vi.mock("@/features/site/server", () => ({
  currentSite: () => Promise.resolve(here.site),
  currentCompanySite: () =>
    Promise.resolve((here.site as { kind: string }).kind === "company" ? here.site : null),
}));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: {}, context: makeContext() }),
  requireGuestContext: vi.fn(),
  enterCompany: vi.fn(),
}));
vi.mock("@/lib/session/write", () => ({
  readInvitationToken: () => Promise.resolve(here.invitation),
  writePlanIntent: vi.fn(),
  readPlanIntent: () => Promise.resolve(null),
}));
vi.mock("@/lib/config/server", () => ({
  getConfig: () => ({ oauthProviders: null, trustedProxyHops: 1 }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request }),
}));

const { loadFeatures, loadOAuthProviders } = await import("./dal/features");
const { registerAction } = await import("./actions/register");
const { createCompanyAction } = await import("@/features/organizations/actions/company");

const atCompany = { kind: "company", host: "app.nube.com", organizationId: "7" };
const atMain = { kind: "main" };
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};

beforeEach(() => {
  here.site = atCompany;
  here.invitation = null;
  request.mockReset();
  request.mockResolvedValue({
    ok: true,
    value: {
      data: {
        registration: true,
        modules: ["oauth"],
        oauth_providers: ["google"],
        password_recovery: true,
      },
    },
  });
});

describe("at the own domain of a company", () => {
  it("there are no providers, which send people back only to the main address", async () => {
    expect(await loadOAuthProviders()).toEqual([]);
    expect(await loadFeatures()).toMatchObject({ SOCIAL_SIGN_IN: false, oauthProviders: [] });
    here.site = { kind: "unavailable" };
    expect(await loadOAuthProviders()).toEqual([]);
    here.site = atMain;
    expect(await loadOAuthProviders()).toEqual(["google"]);
  });

  it("an account is created only with an invitation in hand", async () => {
    expect((await loadFeatures()).REGISTRATION).toBe(false);
    here.invitation = "token";
    expect((await loadFeatures()).REGISTRATION).toBe(true);
    here.site = atMain;
    here.invitation = null;
    expect((await loadFeatures()).REGISTRATION).toBe(true);
  });

  it("the server refuses the form of an account without an invitation", async () => {
    const filled = form({
      firstName: "Ana",
      lastName: "Mora",
      email: "ana@example.com",
      password: "Long-enough-1",
    });
    const sent = () => request.mock.calls.filter(([options]) => "body" in (options as object));
    expect((await registerAction({}, filled)).error).toBe("invalidForm");
    expect(sent()).toEqual([]);
    here.invitation = "token";
    expect((await registerAction({}, filled)).done).toBe(true);
    expect(sent()).toHaveLength(1);
  });

  it("asks for the news only at the main address, with the answer of the box", async () => {
    request.mockResolvedValue({
      ok: true,
      value: { data: { registration: true, news_emails: true, newsletter: true } },
    });
    const filled = (news?: string) =>
      form({
        firstName: "Ana",
        lastName: "Mora",
        email: "ana@example.com",
        password: "Long-enough-1",
        ...(news === undefined ? {} : { news_emails: news }),
      });
    const sent = async (data: FormData) => {
      request.mockClear();
      expect((await registerAction({}, data)).done).toBe(true);
      const call = request.mock.calls.map(([options]) => options as { body?: object });
      return call.find((options) => options.body !== undefined)?.body;
    };
    here.site = atMain;
    expect(await sent(filled("on"))).toMatchObject({ news_emails: true });
    expect(await sent(filled())).toMatchObject({ news_emails: false });
    // The news are of the application: a company does not offer them at its own address
    here.site = atCompany;
    here.invitation = "token";
    expect(await sent(filled("on"))).not.toHaveProperty("news_emails");
  });

  it("the server refuses a company of one's own", async () => {
    expect(await createCompanyAction({}, form({ name: "Mine" }))).toEqual({
      view: { kind: "refused", reason: "creation_not_allowed" },
    });
    expect(request).not.toHaveBeenCalled();
  });
});
