import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext, productionEnv } from "../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { resetTenshiForTests } from "@/lib/tenshi/server";

const mocks = vi.hoisted(() => ({
  endSession: vi.fn(),
  forgetDomain: vi.fn(),
  revalidatePath: vi.fn(),
  requireContext: vi.fn(),
  currentCompanySite: vi.fn(),
}));

vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("es") }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/features/auth/server", () => ({
  endSession: mocks.endSession,
  requireContext: mocks.requireContext,
}));
vi.mock("@/features/site/server", () => ({
  currentCompanySite: mocks.currentCompanySite,
  forgetDomain: mocks.forgetDomain,
}));

const { removeDomainAction, saveDomainAction, verifyDomainAction } =
  await import("./domain-actions");

const proof = { type: "TXT", name: "_tenshi-verify.app.acme.com", value: "tenshi-verify=abc" };
const customDomain = (domain: string | null, status: string | null) => ({
  enabled: true,
  included: true,
  domain,
  status,
  applied: status === "verified",
  records: domain === null ? [] : [proof],
  verified_at: null,
});
const branding = (domain: string | null, status: string | null) => ({
  mode: "white_label",
  level: "white_label",
  applied: true,
  features: { branding: true, white_label: true },
  limits: {
    logo: { max_bytes: 1, min_pixels: 1, max_pixels: 1, content_types: ["image/png"] },
    slug: { min_length: 3, max_length: 40, wait_days: 30 },
    accent: {},
  },
  custom_domain: customDomain(domain, status),
});

let current: string | null;
let answerOf: (call: { method: string; path: string; body: unknown }) => {
  status?: number;
  data: unknown;
};
const calls: { method: string; path: string; body: unknown }[] = [];
const sent = () => calls.filter((call) => call.method !== "GET");
const form = (domain: string) => {
  const data = new FormData();
  data.set("domain", domain);
  return data;
};
const session = { at: "token" };

beforeEach(() => {
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", (input: URL | string, init?: RequestInit) => {
    const call = {
      method: init?.method ?? "GET",
      path: new URL(input).pathname,
      body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : null,
    };
    calls.push(call);
    const { status = 200, data } =
      call.method === "GET" ? { data: branding(current, "pending") } : answerOf(call);
    return Promise.resolve(
      Response.json({ status: { id: 1, message: "m", http_code: status }, data }, { status }),
    );
  });
  calls.length = 0;
  current = null;
  answerOf = () => ({ data: branding("app.acme.com", "pending") });
  mocks.currentCompanySite.mockResolvedValue(null);
  mocks.requireContext.mockResolvedValue({
    session,
    context: makeContext({ permissions: new Map([["organization.update", "all"]]) }),
  });
});
afterEach(() => {
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("saveDomainAction", () => {
  it("sends the name inside what the person pasted, and forgets what this web knew of it", async () => {
    expect(await saveDomainAction({}, form(" https://App.Acme.com/x "))).toEqual({ ok: true });
    expect(sent()).toEqual([
      { method: "PUT", path: "/organization/branding/domain", body: { domain: "app.acme.com" } },
    ]);
    expect(mocks.forgetDomain).toHaveBeenCalledWith("app.acme.com");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/org/brand");
  });

  it("refuses an empty one and one longer than any name, without asking", async () => {
    expect((await saveDomainAction({}, form(" "))).view?.issues?.[0]?.code).toBe("required");
    expect((await saveDomainAction({}, form("a".repeat(254)))).view?.issues?.[0]?.code).toBe(
      "too_long",
    );
    expect(calls).toEqual([]);
  });

  it("refuses a person who may not change the brand", async () => {
    mocks.requireContext.mockResolvedValue({ session, context: makeContext() });
    expect(await saveDomainAction({}, form("app.acme.com"))).toEqual({
      view: { kind: "forbidden" },
    });
    expect((await verifyDomainAction()).view?.kind).toBe("forbidden");
    expect((await removeDomainAction()).view?.kind).toBe("forbidden");
    expect(calls).toEqual([]);
  });

  it("answers the reason of the backend, and the record that proves a domain another company only wrote", async () => {
    answerOf = () => ({
      status: 400,
      data: {
        errors: [{ field: "domain", code: "invalid", params: { reason: "root_domain" } }],
      },
    });
    const wrong = await saveDomainAction({}, form("acme.com"));
    expect(wrong.view?.issues?.[0]?.params?.reason).toBe("root_domain");
    expect(wrong.proof).toEqual([]);

    answerOf = () => ({ status: 409, data: { reason: "domain_taken", records: [proof] } });
    expect(await saveDomainAction({}, form("app.acme.com"))).toMatchObject({
      view: { reason: "domain_taken" },
      proof: [proof],
    });
    answerOf = () => ({ status: 409, data: { reason: "domain_taken" } });
    expect((await saveDomainAction({}, form("app.acme.com"))).proof).toEqual([]);
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("sends who was at the old domain to the main address, with the session of that domain closed", async () => {
    current = "old.acme.com";
    expect(await saveDomainAction({}, form("app.acme.com"))).toEqual({ ok: true });
    expect(mocks.forgetDomain).toHaveBeenCalledWith("old.acme.com");
    expect(mocks.endSession).not.toHaveBeenCalled();
    mocks.currentCompanySite.mockResolvedValue({ host: "old.acme.com" });
    answerOf = () => {
      mocks.currentCompanySite.mockResolvedValue(null);
      return { data: branding("app.acme.com", "pending") };
    };
    await expect(saveDomainAction({}, form("app.acme.com"))).rejects.toThrow(
      "REDIRECT https://app.example.com/sign-in",
    );
    expect(mocks.endSession).toHaveBeenCalledWith(session);
    // The same domain again is not a change
    mocks.currentCompanySite.mockResolvedValue({ host: "app.acme.com" });
    current = "app.acme.com";
    expect(await saveDomainAction({}, form("app.acme.com"))).toEqual({ ok: true });
  });
});

describe("verifyDomainAction", () => {
  const verification = (verified: boolean) => ({
    data: {
      verified,
      custom_domain: customDomain("app.acme.com", verified ? "verified" : "pending"),
      check: {
        txt: { result: verified ? "ok" : "missing", name: "n", expected: "e", found: [] },
        cname: { result: "different", name: "n", expected: "e", found: ["other.example.net"] },
      },
    },
  });

  it("opens a proved domain at once", async () => {
    answerOf = () => verification(true);
    expect(await verifyDomainAction()).toEqual({
      ok: true,
      check: {
        verified: true,
        txt: { result: "ok", found: [] },
        cname: { result: "different", found: ["other.example.net"] },
      },
    });
    expect(mocks.forgetDomain).toHaveBeenCalledWith("app.acme.com");
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/org/brand");
  });

  it("says what it found when the proof is not there, and draws the page no more", async () => {
    answerOf = () => verification(false);
    expect((await verifyDomainAction()).check?.txt.result).toBe("missing");
    expect(mocks.forgetDomain).not.toHaveBeenCalled();
    expect(mocks.revalidatePath).not.toHaveBeenCalled();
  });

  it("says when it could not ask", async () => {
    answerOf = () => ({ status: 503, data: null });
    expect(await verifyDomainAction()).toEqual({ view: { kind: "unavailable" } });
  });
});

describe("removeDomainAction", () => {
  it("removes it and forgets it", async () => {
    current = "app.acme.com";
    answerOf = () => ({ data: branding(null, null) });
    expect(await removeDomainAction()).toEqual({ ok: true });
    expect(sent()).toEqual([
      { method: "DELETE", path: "/organization/branding/domain", body: null },
    ]);
    expect(mocks.forgetDomain).toHaveBeenCalledWith("app.acme.com");
  });

  it("leaves the domain when the person was at it", async () => {
    current = "app.acme.com";
    mocks.currentCompanySite.mockResolvedValue({ host: "app.acme.com" });
    // Once it is removed, nobody's address is what the web finds there
    answerOf = () => {
      mocks.currentCompanySite.mockResolvedValue(null);
      return { data: branding(null, null) };
    };
    await expect(removeDomainAction()).rejects.toThrow("REDIRECT https://app.example.com/sign-in");
    expect(mocks.endSession).toHaveBeenCalledTimes(1);
  });

  it("changes nothing when the backend refuses", async () => {
    current = "app.acme.com";
    mocks.currentCompanySite.mockResolvedValue({ host: "app.acme.com" });
    answerOf = () => ({ status: 404, data: { reason: "custom_domains_off" } });
    expect((await removeDomainAction()).view?.reason).toBe("custom_domains_off");
    expect(mocks.endSession).not.toHaveBeenCalled();
    expect(mocks.forgetDomain).not.toHaveBeenCalled();
  });
});
