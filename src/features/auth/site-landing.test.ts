import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, productionEnv } from "../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import type { SessionData } from "@/lib/session/payload";
import { resetTenshiForTests } from "@/lib/tenshi/server";
import type { Site } from "@/lib/site";

/**
 * A session at the own domain of a company, against a small backend: the agency Nube (7) opens at `app.nube.com`, with the
 * client spaces Taller (31) and Bakery (32). Ana works at the agency, Beto only in the space Taller, Carla in a company of
 * somebody else (90), and Dora belongs to both the agency and that other company.
 */

vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));

/** The address of the request and the session of its cookie. */
const here = vi.hoisted((): { site: unknown; session: unknown } => ({ site: null, session: null }));
const mocks = vi.hoisted(() => ({
  invitation: null as string | null,
  write: {
    writeSessionCookie: vi.fn(),
    clearSessionCookie: vi.fn(),
    writeLocaleCookie: vi.fn(),
    writeThemeCookie: vi.fn(),
    readPlanIntent: () => Promise.resolve(null),
    clearPlanIntent: vi.fn(),
  },
  forgetDomain: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(new Headers()) }));
vi.mock("@/features/site/server", () => ({
  currentSite: () => Promise.resolve(here.site),
  currentCompanySite: () =>
    Promise.resolve((here.site as Site).kind === "company" ? here.site : null),
  forgetDomain: mocks.forgetDomain,
}));
vi.mock("@/lib/session/server", () => ({ readSession: () => Promise.resolve(here.session) }));
vi.mock("@/lib/session/write", () => ({
  ...mocks.write,
  readInvitationToken: () => Promise.resolve(mocks.invitation),
}));

const { handleSiteAccess } = await import("./site-landing");
const { startSession } = await import("./actions/session");
const { loadGuestContext, loadSessionContext } = await import("./dal/site-access");
const { listOrganizations } = await import("./dal/organizations");
const { enterCompany } = await import("./dal/enter-company");

const nube: Site = {
  kind: "company",
  origin: "https://app.nube.com",
  host: "app.nube.com",
  organizationId: "7",
  slug: "nube",
  brand: { displayName: "Nube", logoSrc: null, accent: null, hidePoweredBy: true },
};
const main: Site = { kind: "main", origin: "https://app.example.com" };

interface Row {
  organization_id: string;
  name: string;
  kind?: string;
  status?: string;
  paused?: boolean;
}
interface World {
  /** The company of the session (`null`: none). */
  active: string | null;
  agencyAccess?: string;
  /** `GET /me/organizations/by-domain`: the rows, or the status of a failure. */
  here: Row[] | number;
  all?: Row[];
  clients?: { id: string; agency_id: string }[];
  invitations?: string[];
  platformRole?: boolean;
}

const row = (id: string, over: Partial<Row> = {}): Row => ({
  organization_id: id,
  name: `Company ${id}`,
  kind: "standard",
  status: "active",
  ...over,
});

let world: World;
const calls: { method: string; path: string; query: string; body: unknown }[] = [];
const asked = (path: string) => calls.filter((call) => call.path === path);

function answer(method: string, url: URL, body: unknown): { data: unknown; status?: number } {
  switch (`${method} ${url.pathname}`) {
    case "GET /me/context":
      return {
        data: {
          user: { id: 1, email: "ana@example.com", name: "Ana" },
          role: {
            code: "x",
            name: "X",
            level: 5,
            system_key: world.platformRole === true ? "super_admin" : "client",
          },
          organization:
            world.active === null
              ? null
              : { id: world.active, name: "Active", role: "member", kind: "standard" },
          agency_access:
            world.agencyAccess === undefined
              ? null
              : { agency_id: world.agencyAccess, agency_name: "Nube SA", agency_role: "admin" },
          can_create_organization: true,
          pending_invitations: 3,
          permissions: [],
          ui: [],
          modules: ["oauth", "billing"],
          tenancy: "multi",
          preferences: { locale: "es", theme: "dark" },
        },
      };
    case "GET /me/organizations/by-domain":
      return typeof world.here === "number"
        ? { data: { reason: "not_found" }, status: world.here }
        : { data: world.here };
    case "GET /me/organizations":
      return { data: world.all ?? [] };
    case "GET /me/client_workspaces":
      return { data: world.clients ?? [] };
    case "GET /me/invitations":
      return { data: (world.invitations ?? []).map((id) => ({ organization_id: id })) };
    case "POST /me/organization":
      world.active = (body as { organization_id: string }).organization_id;
      return { data: { access_token: fakeJwt({ exp: 2e9, sid: "n" }), refresh_token: "new" } };
    case "POST /auth/logout":
      return { data: null };
    default:
      throw new Error(`no answer for ${method} ${url.pathname}`);
  }
}

const tokens = { accessToken: fakeJwt({ exp: 2e9, sid: "s" }), refreshToken: "old" };
const session = (): SessionData => ({
  v: 1,
  sid: "s",
  at: tokens.accessToken,
  rt: "old",
  atExp: 2e9,
  org: null,
  created: 1,
  seen: 1,
});
const redirectOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.message.replace("REDIRECT ", "") : "";
  }
  return "no redirect";
};

beforeEach(() => {
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", (input: URL | string, init?: RequestInit) => {
    const url = new URL(input);
    const method = init?.method ?? "GET";
    const body: unknown = typeof init?.body === "string" ? JSON.parse(init.body) : null;
    calls.push({ method, path: url.pathname, query: url.search, body });
    const { data, status = 200 } = answer(method, url, body);
    return Promise.resolve(
      Response.json({ status: { id: 1, message: "m", http_code: status }, data }, { status }),
    );
  });
  calls.length = 0;
  here.site = nube;
  here.session = session();
  mocks.invitation = null;
  world = { active: "7", here: [row("7", { kind: "agency" })] };
});
afterEach(() => {
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

const refusal = { ok: false, error: { status: 403, body: { data: { reason: "other_site" } } } };

describe("loadSessionContext at the domain of a company", () => {
  it("opens for a person of that company, and asks with the accepted name", async () => {
    const result = await loadSessionContext(session());
    expect(result).toMatchObject({ ok: true, value: { organization: { id: "7" } } });
    expect(asked("/me/organizations/by-domain")[0]?.query).toBe("?host=app.nube.com");
    expect(asked("/me/organizations")).toEqual([]);
  });

  it("takes out what does not exist there: new companies, other invitations and the providers", async () => {
    const result = await loadSessionContext(session());
    if (!result.ok) throw new Error("refused");
    expect(result.value).toMatchObject({
      canCreateOrganization: false,
      createOrganizationDenied: "creation_not_allowed",
      pendingInvitations: 0,
      branding: { displayName: "Nube" },
    });
    expect([...result.value.modules]).toEqual(["billing"]);
  });

  it("opens for the people of a client space, who never learn there is an agency", async () => {
    world = { active: "31", here: [row("31")] };
    expect(await loadSessionContext(session())).toMatchObject({
      ok: true,
      value: { organization: { id: "31", kind: "standard" }, agencyAccess: null },
    });
    expect(asked("/me/client_workspaces")).toEqual([]);
  });

  it("opens for a person of the agency inside one of its spaces, and only while they are in the agency", async () => {
    world = { active: "31", agencyAccess: "7", here: [row("7", { kind: "agency" })] };
    expect((await loadSessionContext(session())).ok).toBe(true);
    world = { active: "31", agencyAccess: "7", here: [] };
    expect(await loadSessionContext(session())).toMatchObject(refusal);
    // Through another agency
    world = { active: "55", agencyAccess: "8", here: [row("7", { kind: "agency" })] };
    expect(await loadSessionContext(session())).toMatchObject(refusal);
  });

  it("refuses a session of any other company, or of none", async () => {
    world = { active: "90", here: [] };
    expect(await loadSessionContext(session())).toMatchObject(refusal);
    world = { active: "90", here: [row("7")] };
    expect(await loadSessionContext(session())).toMatchObject(refusal);
    world = { active: null, here: [row("7")] };
    expect(await loadSessionContext(session())).toMatchObject(refusal);
  });

  it("refuses when the backend does not say (a failure, or a backend without the read)", async () => {
    world = { active: "7", here: 500 };
    expect(await loadSessionContext(session())).toMatchObject({
      ok: false,
      error: { status: 500 },
    });
    world = { active: "7", here: 404 };
    expect(await loadSessionContext(session())).toMatchObject(refusal);
    world = { active: "7", here: [{ id: 7 } as unknown as Row] };
    expect(await loadSessionContext(session())).toMatchObject({
      ok: false,
      error: { kind: "invalid_response" },
    });
  });

  it("opens nothing at an address that is nobody's", async () => {
    for (const kind of ["unknown", "unavailable"] as const) {
      here.site = { kind };
      expect(await loadSessionContext(session())).toMatchObject(refusal);
      expect(await loadGuestContext(session())).toMatchObject(refusal);
    }
    expect(calls).toEqual([]);
  });

  it("changes nothing at the main address", async () => {
    here.site = main;
    world = { active: "90", here: 500, all: [row("90"), row("7")] };
    expect(await loadSessionContext(session())).toMatchObject({
      ok: true,
      value: { organization: { id: "90" }, canCreateOrganization: true, pendingInvitations: 3 },
    });
    expect(asked("/me/organizations/by-domain")).toEqual([]);
    const listed = await listOrganizations(session());
    expect(listed.ok ? listed.value.map((item) => item.id) : []).toEqual(["90", "7"]);
  });
});

describe("the companies of the person there", () => {
  it("come from the read of the domain, never from the whole list", async () => {
    world = { active: "7", here: [row("7")], all: [row("7"), row("90")] };
    const listed = await listOrganizations(session());
    expect(listed.ok ? listed.value.map((item) => item.id) : []).toEqual(["7"]);
    expect(asked("/me/organizations")).toEqual([]);
  });
});

describe("enterCompany", () => {
  it("refuses a company of another site before changing anything", async () => {
    world = { active: "7", here: [row("7")], all: [row("7"), row("90")] };
    expect(await enterCompany(session(), "90")).toMatchObject(refusal);
    expect(asked("/me/organization")).toEqual([]);
    expect(mocks.write.writeSessionCookie).not.toHaveBeenCalled();
  });

  it("enters a company of the site, and a client space only for the team of its agency", async () => {
    expect((await enterCompany(session(), "7")).ok).toBe(true);
    world = {
      active: "7",
      here: [row("7", { kind: "agency" })],
      clients: [
        { id: "31", agency_id: "7" },
        { id: "55", agency_id: "8" },
      ],
    };
    expect((await enterCompany(session(), "31")).ok).toBe(true);
    // The space of another agency the person also works for
    expect(await enterCompany(session(), "55")).toMatchObject(refusal);
    // A person who is not in the agency is not even asked about its spaces
    calls.length = 0;
    world = { active: "32", here: [row("32")], clients: [{ id: "31", agency_id: "7" }] };
    expect(await enterCompany(session(), "31")).toMatchObject(refusal);
    expect(asked("/me/client_workspaces")).toEqual([]);
  });

  it("refuses when the check fails, and at an address that is nobody's", async () => {
    world = { active: "7", here: 503 };
    expect(await enterCompany(session(), "7")).toMatchObject({ ok: false });
    here.site = { kind: "unknown" };
    expect(await enterCompany(session(), "7")).toMatchObject(refusal);
    expect(asked("/me/organization")).toEqual([]);
  });
});

describe("signing in there", () => {
  it("lands in the company of the domain", async () => {
    expect(await redirectOf(startSession(tokens, null))).toBe("/app");
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledWith(
      expect.objectContaining({ rt: "old", locale: "es" }),
    );
  });

  it("enters the company of the domain when the account was working in another one", async () => {
    world = { active: "90", here: [row("31"), row("7")] };
    expect(await redirectOf(startSession(tokens, null))).toBe("/app");
    expect(asked("/me/organization")[0]?.body).toEqual({ organization_id: "7" });
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledWith(
      expect.objectContaining({ rt: "new" }),
    );
  });

  it("lands a client of the agency in their space", async () => {
    world = { active: null, here: [row("31")] };
    expect(await redirectOf(startSession(tokens, "/billing"))).toBe("/billing");
    expect(asked("/me/organization")[0]?.body).toEqual({ organization_id: "31" });
  });

  it("closes the session of a person of another company, writes no cookie and says why", async () => {
    world = { active: "90", here: [], all: [row("90")] };
    expect(await redirectOf(startSession(tokens, "/org"))).toBe("/sign-in?access=none");
    expect(asked("/auth/logout")).toHaveLength(1);
    expect(mocks.write.writeSessionCookie).not.toHaveBeenCalled();
    expect(asked("/me/organization")).toEqual([]);
  });

  it("tells who cannot enter now that their company is suspended or paused", async () => {
    world = { active: null, here: [row("31", { paused: true })] };
    expect(await redirectOf(startSession(tokens, null))).toBe("/sign-in?support=paused");
    world = { active: null, here: [row("31", { status: "suspended" })] };
    expect(await redirectOf(startSession(tokens, null))).toBe("/sign-in?support=suspended");
    expect(mocks.write.writeSessionCookie).not.toHaveBeenCalled();
  });

  it("takes a person with an invitation to the page that joins it", async () => {
    world = { active: null, here: [], invitations: ["7"] };
    expect(await redirectOf(startSession(tokens, null))).toBe("/welcome");
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledTimes(1);
    // One of another company is not a reason to stay
    world = { active: null, here: [], invitations: ["90"] };
    expect(await redirectOf(startSession(tokens, null))).toBe("/sign-in?access=none");
    // The link of the email, whatever company it is of: the page that joins it decides
    mocks.invitation = "token-of-the-email";
    expect(await redirectOf(startSession(tokens, null))).toBe("/welcome");
  });

  it("opens nothing when the backend does not say", async () => {
    world = { active: "7", here: 500 };
    expect(await redirectOf(startSession(tokens, null))).toBe("/sign-in?access=retry");
    world = { active: "7", here: 404 };
    expect(await redirectOf(startSession(tokens, null))).toBe("/site-status/not-ready");
    expect(mocks.write.writeSessionCookie).not.toHaveBeenCalled();
    expect(asked("/auth/logout")).toHaveLength(2);
  });

  it("never goes to a page that is only at the main address", async () => {
    world = { active: "7", here: [row("7")], platformRole: true };
    expect(await redirectOf(startSession(tokens, null))).toBe("/app");
    expect(await redirectOf(startSession(tokens, "/platform/users"))).toBe("/app");
    expect(await redirectOf(startSession(tokens, "/org/members?page=2"))).toBe(
      "/org/members?page=2",
    );
  });
});

describe("GET /site-access", () => {
  it("leaves alone a session that is already in the right company", async () => {
    expect(await redirectOf(handleSiteAccess())).toBe("/app");
    expect(mocks.write.writeSessionCookie).not.toHaveBeenCalled();
    expect(mocks.write.clearSessionCookie).not.toHaveBeenCalled();
  });

  it("moves a session to the company of the site, or closes it", async () => {
    world = { active: "90", here: [row("7")] };
    expect(await redirectOf(handleSiteAccess())).toBe("/app");
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledWith(
      expect.objectContaining({ rt: "new", created: 1 }),
    );
    world = { active: "90", here: [] };
    expect(await redirectOf(handleSiteAccess())).toBe("/sign-in?access=none");
    expect(asked("/auth/logout")).toHaveLength(1);
    expect(mocks.write.clearSessionCookie).toHaveBeenCalledTimes(1);
  });

  it("keeps the session when the backend fails, and forgets a domain that no longer opens", async () => {
    world = { active: "7", here: 500 };
    expect(await redirectOf(handleSiteAccess())).toBe("/sign-in?access=retry");
    expect(mocks.forgetDomain).not.toHaveBeenCalled();
    world = { active: "7", here: 404 };
    expect(await redirectOf(handleSiteAccess())).toBe("/site-status/not-ready");
    expect(mocks.forgetDomain).toHaveBeenCalledWith("app.nube.com");
    expect(mocks.write.clearSessionCookie).not.toHaveBeenCalled();
  });

  it("sends a session that was already closed to the sign-in, and leaves its cookie for who wrote it last", async () => {
    world = { active: "7", here: 401 };
    expect(await redirectOf(handleSiteAccess())).toBe("/sign-in");
    expect(mocks.write.clearSessionCookie).not.toHaveBeenCalled();
    expect(asked("/auth/logout")).toEqual([]);
  });

  it("does nothing without a session, nor at the main address", async () => {
    here.session = null;
    expect(await redirectOf(handleSiteAccess())).toBe("/sign-in");
    here.session = session();
    here.site = main;
    expect(await redirectOf(handleSiteAccess())).toBe("/");
    expect(calls).toEqual([]);
  });
});
