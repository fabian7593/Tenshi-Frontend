import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext, productionEnv } from "../../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { createSessionData } from "@/lib/session/payload";
import type { ApiError } from "../dal/sign-in";

const mocks = vi.hoisted(() => ({
  requestHeaders: new Headers(),
  write: {
    writeSessionCookie: vi.fn(),
    clearSessionCookie: vi.fn(),
    writeChallengeCookie: vi.fn(),
    readChallengeCookie: vi.fn(),
    clearChallengeCookie: vi.fn(),
    writeLocaleCookie: vi.fn(),
    writeThemeCookie: vi.fn(),
    keepThemeOfAccount: vi.fn(),
    readInvitationToken: vi.fn<() => Promise<string | null>>(() => Promise.resolve(null)),
  },
  readSession: vi.fn(),
  revalidatePath: vi.fn(),
  signIn: vi.fn(),
  verifyTwoFactor: vi.fn(),
  logout: vi.fn(),
  logoutAll: vi.fn(),
  savePreferences: vi.fn(),
  enterOrganization: vi.fn(),
  loadSessionContext: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/headers", () => ({ headers: () => Promise.resolve(mocks.requestHeaders) }));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidatePath }));
vi.mock("@/lib/session/write", () => mocks.write);
vi.mock("@/lib/session/server", () => ({ readSession: mocks.readSession }));
vi.mock("../dal/sign-in", () => ({
  signIn: mocks.signIn,
  verifyTwoFactor: mocks.verifyTwoFactor,
  backendInfo: (error: { body?: { info?: string } }) => error.body?.info ?? null,
}));
vi.mock("../dal/sign-out", () => ({ logout: mocks.logout, logoutAll: mocks.logoutAll }));
vi.mock("../dal/preferences", () => ({ savePreferences: mocks.savePreferences }));
vi.mock("../dal/organizations", () => ({
  enterOrganization: mocks.enterOrganization,
  listSiteOrganizations: vi.fn(),
  siteOrganizationsOnce: vi.fn(),
}));
vi.mock("../dal/context", () => ({ fetchSessionContext: mocks.loadSessionContext }));
// The main address: what changes at the own domain of a company is in `site-landing.test.ts`
vi.mock("@/features/site/server", () => ({
  currentSite: () => Promise.resolve({ kind: "main", origin: "https://app.example.com" }),
  currentCompanySite: () => Promise.resolve(null),
}));

const { signInAction } = await import("./sign-in");
const { verifyCodeAction, cancelTwoFactorAction } = await import("./two-factor");
const { signOutAction, signOutEverywhereAction } = await import("./sign-out");
const { setPreferenceAction } = await import("./preferences");
const { switchOrganizationAction } = await import("./organization");

const http = (status: number, body: unknown = null): ApiError => ({
  kind: "http",
  status,
  requestId: "r",
  message: null,
  retryAfter: null,
  body,
});
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const redirectOf = async (promise: Promise<unknown>) => {
  try {
    await promise;
  } catch (error) {
    return error instanceof Error ? error.message : "";
  }
  return "";
};
const tokens = { accessToken: "at", refreshToken: "rt" };
const asRole = (systemKey: "client" | "super_admin") =>
  makeContext({
    role: { code: "x", name: "X", level: 1, systemKey },
    locale: "es",
    theme: "dark",
  });

beforeEach(() => {
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  mocks.requestHeaders = new Headers();
  mocks.loadSessionContext.mockResolvedValue({ ok: true, value: asRole("client") });
  mocks.write.readChallengeCookie.mockResolvedValue({ challenge: "c-1", returnTo: null });
});
afterEach(() => {
  resetConfigForTests();
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});

describe("signInAction", () => {
  const credentials = { email: "ana@example.com", password: "pw" };

  it("rejects a malformed form and keeps the email", async () => {
    expect(await signInAction({}, form({ email: "not-an-email", password: "x" }))).toEqual({
      error: "invalidForm",
      email: "not-an-email",
    });
    expect(await signInAction({}, new FormData())).toEqual({
      error: "invalidForm",
      email: undefined,
    });
    expect(mocks.signIn).not.toHaveBeenCalled();
  });

  it("gives one message for every refusal and keeps the typed email", async () => {
    for (const status of [400, 401, 403, 404]) {
      mocks.signIn.mockResolvedValue({ ok: false, error: http(status) });
      expect(await signInAction({}, form(credentials))).toEqual({
        error: "invalidCredentials",
        email: "ana@example.com",
      });
    }
  });

  it("tells a rate limit and an unavailable backend apart", async () => {
    mocks.signIn.mockResolvedValue({ ok: false, error: http(429) });
    expect((await signInAction({}, form(credentials))).error).toBe("tooManyRequests");
    mocks.signIn.mockResolvedValue({ ok: false, error: http(500) });
    expect((await signInAction({}, form(credentials))).error).toBe("unavailable");
    mocks.signIn.mockResolvedValue({
      ok: false,
      error: { kind: "network", requestId: "r", message: "down" },
    });
    expect((await signInAction({}, form(credentials))).error).toBe("unavailable");
  });

  it("opens the session and goes to the area of the role", async () => {
    mocks.signIn.mockResolvedValue({ ok: true, value: { step: "tokens", tokens } });
    expect(await redirectOf(signInAction({}, form(credentials)))).toBe("REDIRECT /app");
    const stored = mocks.write.writeSessionCookie.mock.calls[0]?.[0] as {
      at: string;
      rt: string;
      locale: string;
    };
    expect(stored).toMatchObject({ at: "at", rt: "rt", locale: "es" });
    expect(mocks.write.writeLocaleCookie).toHaveBeenCalledWith("es");
    expect(mocks.write.keepThemeOfAccount).toHaveBeenCalledWith("dark");

    mocks.loadSessionContext.mockResolvedValue({ ok: true, value: asRole("super_admin") });
    expect(await redirectOf(signInAction({}, form(credentials)))).toBe("REDIRECT /platform");
  });

  it("leaves the theme of this browser alone when the backend keeps none", async () => {
    mocks.signIn.mockResolvedValue({ ok: true, value: { step: "tokens", tokens } });
    const loaded = asRole("super_admin");
    mocks.loadSessionContext.mockResolvedValue({
      ok: true,
      value: { ...loaded, modules: new Set(["users"]) },
    });
    await redirectOf(signInAction({}, form(credentials)));
    expect(mocks.write.writeLocaleCookie).toHaveBeenCalled();
    expect(mocks.write.keepThemeOfAccount).not.toHaveBeenCalled();
  });

  it("goes back to a safe return path and ignores an external one", async () => {
    mocks.signIn.mockResolvedValue({ ok: true, value: { step: "tokens", tokens } });
    expect(await redirectOf(signInAction({}, form({ ...credentials, returnTo: "/account" })))).toBe(
      "REDIRECT /account",
    );
    expect(
      await redirectOf(
        signInAction({}, form({ ...credentials, returnTo: "https://evil.example.com" })),
      ),
    ).toBe("REDIRECT /app");
  });

  it("goes on to the invitation whose link brought the person, also when they already have a company", async () => {
    mocks.signIn.mockResolvedValue({ ok: true, value: { step: "tokens", tokens } });
    mocks.write.readInvitationToken.mockResolvedValueOnce("token-of-the-email");
    expect(await redirectOf(signInAction({}, form(credentials)))).toBe("REDIRECT /welcome");
  });

  it("still signs in when the context cannot be read (the page shows the error)", async () => {
    mocks.signIn.mockResolvedValue({ ok: true, value: { step: "tokens", tokens } });
    mocks.loadSessionContext.mockResolvedValue({ ok: false, error: http(404) });
    expect(await redirectOf(signInAction({}, form(credentials)))).toBe("REDIRECT /app");
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledOnce();
    expect(mocks.write.writeLocaleCookie).not.toHaveBeenCalled();
  });

  it("keeps the challenge in its sealed cookie when 2FA is on", async () => {
    mocks.signIn.mockResolvedValue({ ok: true, value: { step: "two_factor", challenge: "c-9" } });
    expect(await redirectOf(signInAction({}, form({ ...credentials, returnTo: "/account" })))).toBe(
      "REDIRECT /two-factor",
    );
    expect(mocks.write.writeChallengeCookie).toHaveBeenCalledWith({
      challenge: "c-9",
      returnTo: "/account",
    });
    expect(mocks.write.writeSessionCookie).not.toHaveBeenCalled();
    await redirectOf(signInAction({}, form(credentials)));
    expect(mocks.write.writeChallengeCookie).toHaveBeenLastCalledWith({
      challenge: "c-9",
      returnTo: null,
    });
  });

  it("forwards the IP counted from the right, never one written by the client", async () => {
    mocks.requestHeaders = new Headers({ "x-forwarded-for": "6.6.6.6, 203.0.113.9" });
    mocks.signIn.mockResolvedValue({ ok: false, error: http(401) });
    await signInAction({}, form(credentials));
    expect(mocks.signIn).toHaveBeenCalledWith(expect.anything(), "203.0.113.9");
    vi.stubEnv("TENSHI_FRONTEND_TRUSTED_PROXY_HOPS", "0");
    resetConfigForTests();
    await signInAction({}, form(credentials));
    expect(mocks.signIn).toHaveBeenLastCalledWith(expect.anything(), undefined);
  });
});

describe("verifyCodeAction", () => {
  it("goes back to sign-in when there is no pending challenge", async () => {
    mocks.write.readChallengeCookie.mockResolvedValue(null);
    expect(await redirectOf(verifyCodeAction({}, form({ code: "123456" })))).toBe(
      "REDIRECT /sign-in?expired=1",
    );
  });

  it("rejects a code with a wrong shape without calling the backend", async () => {
    expect(await verifyCodeAction({}, form({ code: "12" }))).toEqual({ error: "invalidForm" });
    expect(mocks.verifyTwoFactor).not.toHaveBeenCalled();
  });

  it("answers a wrong code with its own message key and never the text of the backend", async () => {
    mocks.verifyTwoFactor.mockResolvedValue({
      ok: false,
      error: http(401, { info: "Incorrect or expired code" }),
    });
    expect(await verifyCodeAction({}, form({ code: "000000" }))).toEqual({
      error: "invalidCode",
    });
    mocks.verifyTwoFactor.mockResolvedValue({ ok: false, error: http(401) });
    expect(await verifyCodeAction({}, form({ code: "000000" }))).toEqual({ error: "invalidCode" });
    mocks.verifyTwoFactor.mockResolvedValue({ ok: false, error: http(503) });
    expect((await verifyCodeAction({}, form({ code: "000000" }))).error).toBe("unavailable");
  });

  it("signs in with a valid code, clears the challenge and returns to the saved path", async () => {
    mocks.write.readChallengeCookie.mockResolvedValue({ challenge: "c-1", returnTo: "/account" });
    mocks.verifyTwoFactor.mockResolvedValue({ ok: true, value: tokens });
    expect(await redirectOf(verifyCodeAction({}, form({ code: "AAAA-BBBB-CCCC" })))).toBe(
      "REDIRECT /account",
    );
    expect(mocks.verifyTwoFactor).toHaveBeenCalledWith(
      { challenge: "c-1", code: "AAAA-BBBB-CCCC" },
      undefined,
    );
    expect(mocks.write.clearChallengeCookie).toHaveBeenCalled();
    expect(mocks.write.writeSessionCookie).toHaveBeenCalled();
  });

  it("can be cancelled", async () => {
    expect(await redirectOf(cancelTwoFactorAction())).toBe("REDIRECT /sign-in");
    expect(mocks.write.clearChallengeCookie).toHaveBeenCalled();
  });
});

describe("sign out", () => {
  const session = createSessionData(tokens, Date.now());

  it("revokes the session in the backend and clears the cookie", async () => {
    mocks.readSession.mockResolvedValue(session);
    mocks.logout.mockResolvedValue({ ok: true, value: null });
    expect(await redirectOf(signOutAction())).toBe("REDIRECT /sign-in");
    expect(mocks.logout).toHaveBeenCalledWith(session, undefined);
    expect(mocks.write.clearSessionCookie).toHaveBeenCalled();
  });

  it("clears the cookie even when the backend does not answer or there is no session", async () => {
    mocks.readSession.mockResolvedValue(session);
    mocks.logout.mockResolvedValue({ ok: false, error: http(503) });
    await redirectOf(signOutAction());
    expect(mocks.write.clearSessionCookie).toHaveBeenCalledTimes(1);
    mocks.readSession.mockResolvedValue(null);
    await redirectOf(signOutAction());
    expect(mocks.logout).toHaveBeenCalledTimes(1);
    expect(mocks.write.clearSessionCookie).toHaveBeenCalledTimes(2);
  });

  it("signs out everywhere", async () => {
    mocks.readSession.mockResolvedValue(session);
    mocks.logoutAll.mockResolvedValue({ ok: true, value: null });
    expect(await redirectOf(signOutEverywhereAction())).toBe("REDIRECT /sign-in");
    expect(mocks.logoutAll).toHaveBeenCalledWith(session, undefined);
    mocks.readSession.mockResolvedValue(null);
    await redirectOf(signOutEverywhereAction());
    expect(mocks.logoutAll).toHaveBeenCalledTimes(1);
  });
});

describe("setPreferenceAction", () => {
  const session = createSessionData(tokens, Date.now());

  it("rejects values that are not a supported language or theme", async () => {
    expect(await setPreferenceAction({ language: "xx" })).toEqual({ ok: false, reason: "invalid" });
    expect(await setPreferenceAction({ theme: "purple" })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(await setPreferenceAction("nope")).toEqual({ ok: false, reason: "invalid" });
  });

  it("changes the cookies only when there is no session", async () => {
    mocks.readSession.mockResolvedValue(null);
    expect(await setPreferenceAction({ language: "es", theme: "dark" })).toEqual({ ok: true });
    expect(mocks.write.writeLocaleCookie).toHaveBeenCalledWith("es");
    expect(mocks.write.writeThemeCookie).toHaveBeenCalledWith("dark");
    expect(mocks.savePreferences).not.toHaveBeenCalled();
  });

  it("keeps the preference in the backend and in the session", async () => {
    mocks.readSession.mockResolvedValue(session);
    mocks.savePreferences.mockResolvedValue({ ok: true, value: null });
    expect(await setPreferenceAction({ language: "es" })).toEqual({ ok: true });
    expect(mocks.savePreferences).toHaveBeenCalledWith(session, { language: "es" });
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledWith({ ...session, locale: "es" });
    expect(mocks.revalidatePath).toHaveBeenCalledWith("/", "layout");
    await setPreferenceAction({ theme: "light" });
    expect(mocks.savePreferences).toHaveBeenLastCalledWith(session, { theme: "light" });
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledTimes(1);
  });

  it("says when the backend could not save it (the screen keeps the change)", async () => {
    mocks.readSession.mockResolvedValue(session);
    mocks.savePreferences.mockResolvedValue({ ok: false, error: http(500) });
    expect(await setPreferenceAction({ theme: "dark" })).toEqual({
      ok: false,
      reason: "saveFailed",
    });
  });
});

describe("switchOrganizationAction", () => {
  const session = { ...createSessionData(tokens, Date.now() - 5000, "es"), org: "o1" };

  it("goes to sign-in without a session or with an empty id", async () => {
    mocks.readSession.mockResolvedValue(null);
    expect(await redirectOf(switchOrganizationAction("o2"))).toBe("REDIRECT /sign-in");
    mocks.readSession.mockResolvedValue(session);
    expect(await redirectOf(switchOrganizationAction(""))).toBe("REDIRECT /sign-in");
  });

  it("replaces the cookie with the new tokens and keeps the sign-in time and the language", async () => {
    mocks.readSession.mockResolvedValue(session);
    mocks.enterOrganization.mockResolvedValue({
      ok: true,
      value: { accessToken: "at2", refreshToken: "rt2" },
    });
    expect(await redirectOf(switchOrganizationAction("o2"))).toBe("REDIRECT /app");
    expect(mocks.write.writeSessionCookie).toHaveBeenCalledWith(
      expect.objectContaining({ at: "at2", rt: "rt2", locale: "es", created: session.created }),
    );
  });

  it("does not touch the session when the backend refuses", async () => {
    mocks.readSession.mockResolvedValue(session);
    mocks.enterOrganization.mockResolvedValue({ ok: false, error: http(404) });
    expect(await redirectOf(switchOrganizationAction("o9"))).toBe(
      "REDIRECT /account/companies?refused=1",
    );
    expect(mocks.write.writeSessionCookie).not.toHaveBeenCalled();
  });
});
