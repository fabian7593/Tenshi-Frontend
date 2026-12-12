import { afterEach, describe, expect, it, vi } from "vitest";
import { productionEnv, fakeJwt } from "../../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { createSessionData } from "@/lib/session/payload";
import { resetTenshiForTests } from "@/lib/tenshi/server";
import { fetchSessionContext } from "./context";
import { refreshTokens } from "./refresh";

vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("ja") }));

const envelopeOf = (data: unknown, status = 200) =>
  Response.json(
    { status: { id: 1, message: "m", http_code: status }, data, info: null },
    { status },
  );
const fetchMock = vi.fn<(input: URL | string, init?: RequestInit) => Promise<Response>>();

function arrange() {
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", fetchMock);
}

afterEach(() => {
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

describe("refreshTokens", () => {
  it("returns the new tokens", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf({ access_token: "a2", refresh_token: "r2" }));
    expect(await refreshTokens("r1", { clientIp: "203.0.113.2" })).toEqual({
      kind: "ok",
      accessToken: "a2",
      refreshToken: "r2",
    });
    const init = fetchMock.mock.calls[0]?.[1];
    expect(init?.method).toBe("POST");
    expect(new Headers(init?.headers).get("x-forwarded-for")).toBe("203.0.113.2");
  });

  it("keeps using the current refresh token when the backend does not rotate it", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf({ access_token: "a2" }));
    expect(await refreshTokens("r1", {})).toEqual({
      kind: "ok",
      accessToken: "a2",
      refreshToken: "r1",
    });
    fetchMock.mockResolvedValue(envelopeOf({ access_token: "a3", refresh_token: null }));
    expect(await refreshTokens("r1", {})).toMatchObject({ refreshToken: "r1" });
  });

  it("says rejected when the backend refuses the token", async () => {
    arrange();
    for (const status of [400, 401, 403]) {
      fetchMock.mockResolvedValue(envelopeOf(null, status));
      expect(await refreshTokens("r1", {})).toEqual({ kind: "rejected" });
    }
  });

  it("keeps the session for a wrong API key of the web, a busy backend, a failure or a bad answer", async () => {
    arrange();
    fetchMock.mockResolvedValue(
      Response.json(
        { status: { id: 1, message: "Invalid API key", http_code: 401 }, data: null },
        { status: 401 },
      ),
    );
    expect(await refreshTokens("r1", {})).toEqual({ kind: "unavailable" });
    fetchMock.mockResolvedValue(envelopeOf(null, 429));
    expect(await refreshTokens("r1", {})).toEqual({ kind: "unavailable" });
    fetchMock.mockResolvedValue(envelopeOf(null, 500));
    expect(await refreshTokens("r1", {})).toEqual({ kind: "unavailable" });
    fetchMock.mockRejectedValue(new TypeError("down"));
    expect(await refreshTokens("r1", {})).toEqual({ kind: "unavailable" });
    fetchMock.mockResolvedValue(envelopeOf({ nope: 1 }));
    expect(await refreshTokens("r1", {})).toEqual({ kind: "unavailable" });
  });
});

describe("fetchSessionContext", () => {
  const session = () =>
    createSessionData(
      { accessToken: fakeJwt({ exp: Math.floor(Date.now() / 1000) + 900 }), refreshToken: "r" },
      Date.now(),
    );
  const wire = {
    user: { id: 1, email: "user@example.com", name: "User" },
    role: { code: "client", name: "Client", level: 10, system_key: "client" },
    organization: null,
    permissions: [{ key: "user.get_one", scope: "own" }],
    ui: [],
    modules: ["users"],
    tenancy: "single",
    preferences: { locale: "en", theme: "system" },
  };

  it("calls /me/context with the bearer token and maps the answer", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf(wire));
    const result = await fetchSessionContext(session());
    expect(result.ok && result.value.permissions.get("user.get_one")).toBe("own");
    expect(String(fetchMock.mock.calls[0]?.[0])).toBe("http://backend.internal:3000/me/context");
    const headers = new Headers(fetchMock.mock.calls[0]?.[1]?.headers);
    expect(headers.get("authorization")).toMatch(/^Bearer /);
    // The name of the role and of the chosen plan come in the language of the page
    expect(headers.get("accept-language")).toBe("ja");
  });

  it("takes a role with no name: nothing is shown for it, never its code", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf({ ...wire, role: { ...wire.role, name: null } }));
    const result = await fetchSessionContext(session());
    expect(result.ok && result.value.role).toEqual({
      code: "client",
      name: "",
      description: null,
      level: 10,
      systemKey: "client",
    });
  });

  it("returns the error of the client when the call fails", async () => {
    arrange();
    fetchMock.mockResolvedValue(envelopeOf(null, 401));
    const result = await fetchSessionContext(session());
    expect(!result.ok && result.error.kind).toBe("http");
  });
});
