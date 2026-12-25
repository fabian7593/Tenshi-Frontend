import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { createSessionData } from "@/lib/session/payload";
import { resetTenshiForTests } from "@/lib/tenshi/server";
import { enterOrganization, listOrganizations } from "./organizations";
import { savePreferences } from "./preferences";
import { signIn, verifyTwoFactor } from "./sign-in";
import { logout, logoutAll } from "./sign-out";

// A request to the main address: no other read goes out to know whose it is
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers({ host: "app.example.com" })),
}));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("es") }));

const envelopeOf = (data: unknown, status = 200, info: string | null = null) =>
  Response.json({ status: { id: 1, message: "m", http_code: status }, data, info }, { status });
const fetchMock = vi.fn<(input: URL | string, init?: RequestInit) => Promise<Response>>();

function arrange() {
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", fetchMock);
}
const session = () => createSessionData({ accessToken: "at-1", refreshToken: "rt-1" }, Date.now());
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls.at(-1) ?? [];
  return {
    url: String(url),
    method: init?.method,
    body: typeof init?.body === "string" ? (JSON.parse(init.body) as unknown) : undefined,
    headers: new Headers(init?.headers),
  };
};

afterEach(() => {
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("signIn", () => {
  it("posts the credentials in the body and returns the tokens", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf({ access_token: "a", refresh_token: "r" }));
    const result = await signIn({ email: "ana@example.com", password: "pw" }, "203.0.113.7");
    expect(result).toEqual({
      ok: true,
      value: { step: "tokens", tokens: { accessToken: "a", refreshToken: "r" } },
    });
    const call = lastCall();
    expect(call.url).toBe("http://backend.internal:3000/auth/login");
    expect(call.method).toBe("POST");
    expect(call.body).toEqual({ email: "ana@example.com", password: "pw" });
    expect(call.url).not.toContain("pw");
    expect(call.headers.get("x-forwarded-for")).toBe("203.0.113.7");
    expect(call.headers.get("authorization")).toBeNull();
  });

  it("returns the challenge when the account has 2FA", async () => {
    arrange();
    fetchMock.mockResolvedValue(
      envelopeOf({ two_factor_required: true, challenge: "c-1", expires_in: 300 }),
    );
    expect(await signIn({ email: "a@b.co", password: "x" }, undefined)).toEqual({
      ok: true,
      value: { step: "two_factor", challenge: "c-1" },
    });
  });

  it("passes the failure through (wrong credentials, rate limit, no answer, odd answer)", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf(null, 401));
    const refused = await signIn({ email: "a@b.co", password: "x" }, undefined);
    expect(!refused.ok && refused.error).toMatchObject({ kind: "http", status: 401 });
    fetchMock.mockRejectedValue(new TypeError("down"));
    const down = await signIn({ email: "a@b.co", password: "x" }, undefined);
    expect(!down.ok && down.error.kind).toBe("network");
    fetchMock.mockResolvedValue(envelopeOf({ nothing: true }));
    const odd = await signIn({ email: "a@b.co", password: "x" }, undefined);
    expect(!odd.ok && odd.error.kind).toBe("invalid_response");
  });
});

describe("verifyTwoFactor", () => {
  it("sends the challenge and the code and returns the tokens", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf({ access_token: "a2", refresh_token: "r2" }));
    expect(await verifyTwoFactor({ challenge: "c-1", code: "123456" }, "203.0.113.7")).toEqual({
      ok: true,
      value: { accessToken: "a2", refreshToken: "r2" },
    });
    expect(lastCall().url).toBe("http://backend.internal:3000/auth/2fa/verify");
    expect(lastCall().body).toEqual({ challenge: "c-1", code: "123456" });
  });

  it("returns a wrong code as an error that carries the backend message", async () => {
    arrange();
    fetchMock.mockResolvedValue(
      Response.json(
        {
          status: { id: 4, message: "Unauthorized", http_code: 401 },
          data: null,
          info: "Incorrect or expired code",
        },
        { status: 401 },
      ),
    );
    const result = await verifyTwoFactor({ challenge: "c-1", code: "000000" }, undefined);
    expect(!result.ok && result.error.kind === "http" && result.error.status).toBe(401);
  });
});

describe("logout and logoutAll", () => {
  it("revokes the session with the refresh token in the body and the access token as bearer", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf(null));
    expect((await logout(session(), "203.0.113.7")).ok).toBe(true);
    expect(lastCall().url).toBe("http://backend.internal:3000/auth/logout");
    expect(lastCall().body).toEqual({ refresh_token: "rt-1" });
    expect(lastCall().headers.get("authorization")).toBe("Bearer at-1");
    expect(lastCall().url).not.toContain("rt-1");
  });

  it("ends every session of the user", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf(null));
    expect((await logoutAll(session(), undefined)).ok).toBe(true);
    expect(lastCall().url).toBe("http://backend.internal:3000/auth/logout_all");
    expect(lastCall().headers.get("authorization")).toBe("Bearer at-1");
  });

  it("reports a failure without throwing", async () => {
    arrange();
    fetchMock.mockRejectedValue(new TypeError("down"));
    expect((await logout(session(), undefined)).ok).toBe(false);
  });
});

describe("organizations", () => {
  it("lists where the user belongs", async () => {
    arrange();
    fetchMock.mockResolvedValue(
      envelopeOf([
        {
          organization_id: "o1",
          name: "Acme",
          role_code: "org_owner",
          role_name: "Organization owner",
          current: true,
        },
        { organization_id: 2, name: "Globex" },
        {
          organization_id: "o3",
          name: "Initech",
          role_code: "owner",
          status: "suspended",
          suspended_reason: "Unpaid invoice",
          kind: "agency",
        },
        {
          organization_id: "o4",
          name: "Bella",
          kind: "client",
          agency: { id: "o3", name: " Initech " },
          paused: true,
        },
        // A client the backend does not name the agency of, and a kind the web does not know
        { organization_id: "o5", name: "Nube", kind: "client", agency: { id: "x", name: " " } },
        { organization_id: "o6", name: "Odd", kind: "reseller", agency: "nope" },
      ]),
    );
    const plain = { kind: "standard", agencyName: null, paused: false, onHold: false };
    expect(await listOrganizations(session())).toEqual({
      ok: true,
      value: [
        {
          id: "o1",
          name: "Acme",
          role: "org_owner",
          roleName: "Organization owner",
          current: true,
          suspended: false,
          suspendedReason: null,
          ...plain,
        },
        {
          id: "2",
          name: "Globex",
          role: "",
          roleName: null,
          current: false,
          suspended: false,
          suspendedReason: null,
          ...plain,
        },
        {
          id: "o3",
          name: "Initech",
          role: "owner",
          roleName: null,
          current: false,
          suspended: true,
          suspendedReason: "Unpaid invoice",
          ...plain,
          kind: "agency",
        },
        {
          id: "o4",
          name: "Bella",
          role: "",
          roleName: null,
          current: false,
          suspended: false,
          suspendedReason: null,
          kind: "client",
          agencyName: "Initech",
          paused: true,
          onHold: false,
        },
        {
          id: "o5",
          name: "Nube",
          role: "",
          roleName: null,
          current: false,
          suspended: false,
          suspendedReason: null,
          ...plain,
          kind: "client",
        },
        {
          id: "o6",
          name: "Odd",
          role: "",
          roleName: null,
          current: false,
          suspended: false,
          suspendedReason: null,
          ...plain,
        },
      ],
    });
    expect(lastCall().url).toBe("http://backend.internal:3000/me/organizations");
  });

  it("asks for the companies that suspended the person only where a page says why", async () => {
    arrange();
    fetchMock.mockResolvedValue(
      envelopeOf([{ organization_id: "o7", name: "Luna", status: "active", on_hold: true }]),
    );
    const listed = await listOrganizations(session(), { withOnHold: true });
    expect(listed.ok && listed.value[0]).toMatchObject({
      id: "o7",
      onHold: true,
      suspended: false,
    });
    expect(lastCall().url).toBe("http://backend.internal:3000/me/organizations?on_hold=true");
  });

  it("enters an organization and returns the new tokens", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf({ access_token: "a3", refresh_token: "r3" }));
    expect(await enterOrganization(session(), "o2")).toEqual({
      ok: true,
      value: { accessToken: "a3", refreshToken: "r3" },
    });
    expect(lastCall().body).toEqual({ organization_id: "o2" });
  });

  it("passes failures through", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf(null, 404));
    expect((await listOrganizations(session())).ok).toBe(false);
    expect((await enterOrganization(session(), "nope")).ok).toBe(false);
  });
});

describe("savePreferences", () => {
  it("puts the language and theme", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf({ theme: "dark" }));
    expect((await savePreferences(session(), { theme: "dark", language: "es" })).ok).toBe(true);
    expect(lastCall().method).toBe("PUT");
    expect(lastCall().url).toBe("http://backend.internal:3000/me/preferences");
    expect(lastCall().body).toEqual({ theme: "dark", language: "es" });
  });

  it("keeps the language in the account when the backend has the module off", async () => {
    arrange();
    fetchMock.mockImplementation((input) =>
      Promise.resolve(
        String(input).endsWith("/me/preferences") ? envelopeOf(null, 404) : envelopeOf({}),
      ),
    );
    expect((await savePreferences(session(), { theme: "dark", language: "es" })).ok).toBe(true);
    expect(lastCall().url).toBe("http://backend.internal:3000/me/profile");
    expect(lastCall().body).toEqual({ language: "es" });
    // The theme is of this browser: nothing else to save
    fetchMock.mockClear();
    expect((await savePreferences(session(), { theme: "dark" })).ok).toBe(true);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("says when the backend could not save it", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf(null, 400));
    expect((await savePreferences(session(), { language: "es" })).ok).toBe(false);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});
