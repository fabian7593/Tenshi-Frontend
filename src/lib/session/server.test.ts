import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext, productionEnv } from "../../../test/helpers";
import { resetConfigForTests } from "../config/server";
import { parseEnvironment } from "../config/schema";

const jar = new Map<string, string>();
const requestHeaders = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    }),
  headers: () => Promise.resolve({ get: (name: string) => requestHeaders.get(name) ?? null }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const { ContextUnavailableError, readSession, requireContext, requireSession } =
  await import("./server");
const { createSessionData, sealSession } = await import("./payload");
const { fakeJwt } = await import("../../../test/helpers");

function login(env: Record<string, string | undefined>) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const parsed = parseEnvironment(env);
  if (!parsed.ok) throw new Error("bad env");
  const data = createSessionData(
    { accessToken: fakeJwt({ exp: Math.floor(Date.now() / 1000) + 900 }), refreshToken: "r" },
    Date.now(),
  );
  jar.set("__Host-tenshi_session", sealSession(data, parsed.config.sessionKeys, Date.now()));
  return data;
}

beforeEach(() => {
  jar.clear();
  requestHeaders.clear();
  resetConfigForTests();
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("readSession and requireSession", () => {
  it("returns null without a cookie and redirects to sign-in with a safe returnTo", async () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    requestHeaders.set("x-tenshi-return-to", "/platform/users?page=2");
    expect(await readSession()).toBeNull();
    await expect(requireSession()).rejects.toThrow(
      "REDIRECT /sign-in?returnTo=%2Fplatform%2Fusers%3Fpage%3D2",
    );
  });

  it("ignores an unsafe returnTo and a cookie that does not open", async () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    jar.set("__Host-tenshi_session", "garbage");
    requestHeaders.set("x-tenshi-return-to", "https://evil.example.com");
    await expect(requireSession()).rejects.toThrow("REDIRECT /sign-in");
    await expect(requireSession()).rejects.not.toThrow("returnTo");
  });

  it("returns the session when the cookie opens", async () => {
    const data = login(productionEnv());
    expect(await requireSession()).toEqual(data);
  });
});

describe("requireContext", () => {
  it("returns session and context", async () => {
    const data = login(productionEnv());
    const context = makeContext();
    const loader = vi.fn(() => Promise.resolve({ ok: true as const, value: context }));
    expect(await requireContext(loader)).toEqual({ session: data, context });
  });

  it("goes back to sign-in when the backend refuses the token", async () => {
    login(productionEnv());
    requestHeaders.set("x-tenshi-return-to", "/app");
    const loader = () =>
      Promise.resolve({ ok: false as const, error: { kind: "http", status: 401 } });
    await expect(requireContext(loader)).rejects.toThrow("REDIRECT /sign-in?returnTo=%2Fapp");
  });

  it("tells the person why their session was closed, and keeps the page they asked for", async () => {
    login(productionEnv());
    const closed = (reason: string) => () =>
      Promise.resolve({
        ok: false as const,
        error: { kind: "http", status: 401, body: { success: false, data: { reason } } },
      });
    await expect(requireContext(closed("session_closed_by_admin"))).rejects.toThrow(
      "REDIRECT /sign-in?ended=session_closed_by_admin",
    );
    requestHeaders.set("x-tenshi-return-to", "/account");
    await expect(requireContext(closed("password_changed"))).rejects.toThrow(
      "REDIRECT /sign-in?returnTo=%2Faccount&ended=password_changed",
    );
    // A reason the web does not know says nothing
    await expect(requireContext(closed("anything"))).rejects.toThrow(
      /^REDIRECT \/sign-in\?returnTo=%2Faccount$/,
    );
  });

  it("tells the person why when the company or the client space ended under them", async () => {
    login(productionEnv());
    const refused = (status: number, reason: string) => () =>
      Promise.resolve({
        ok: false as const,
        error: { kind: "http", status, body: { success: false, data: { reason } } },
      });
    await expect(requireContext(refused(401, "organization_suspended"))).rejects.toThrow(
      "REDIRECT /sign-in?support=suspended",
    );
    await expect(requireContext(refused(403, "organization_closed"))).rejects.toThrow(
      "REDIRECT /sign-in?support=closed",
    );
    // 2.1p: a client space its agency paused answers 409 (or 401 on the refresh)
    await expect(requireContext(refused(409, "workspace_paused"))).rejects.toThrow(
      "REDIRECT /sign-in?support=paused",
    );
    await expect(requireContext(refused(401, "workspace_paused"))).rejects.toThrow(
      "REDIRECT /sign-in?support=paused",
    );
    // Any other 409 is not the end of a session
    await expect(requireContext(refused(409, "already_canceled"))).rejects.toBeInstanceOf(
      ContextUnavailableError,
    );
  });

  it("raises an error for the error page on any other failure", async () => {
    login(productionEnv());
    const loader = () => Promise.resolve({ ok: false as const, error: { kind: "timeout" } });
    await expect(requireContext(loader)).rejects.toBeInstanceOf(ContextUnavailableError);
    const http500 = () =>
      Promise.resolve({ ok: false as const, error: { kind: "http", status: 500 } });
    await expect(requireContext(http500)).rejects.toThrow(/http/);
  });
});
