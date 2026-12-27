import { beforeEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../test/helpers";
import { resetConfigForTests } from "../config/server";

interface Written {
  value: string;
  options: Record<string, unknown>;
}
const jar = new Map<string, Written>();

vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => (jar.has(name) ? { value: jar.get(name)?.value } : undefined),
      set: (name: string, value: string, options: Record<string, unknown>) => {
        jar.set(name, { value, options });
      },
    }),
}));

const write = await import("./write");
const { createSessionData, openSession } = await import("./payload");
const { parseEnvironment } = await import("../config/schema");

function arrange(env: Record<string, string | undefined> = productionEnv()) {
  for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
  const parsed = parseEnvironment(env);
  if (!parsed.ok) throw new Error("bad env");
  return parsed.config;
}

beforeEach(() => {
  jar.clear();
  resetConfigForTests();
  vi.unstubAllEnvs();
});

describe("cookie writers", () => {
  it("writes a sealed, httpOnly, SameSite=Lax session cookie with the __Host- prefix on https", async () => {
    const config = arrange();
    const data = createSessionData({ accessToken: "a", refreshToken: "r" }, Date.now(), "es");
    await write.writeSessionCookie(data);
    const written = jar.get("__Host-tenshi_session");
    expect(written?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      secure: true,
      path: "/",
    });
    const opened = openSession(written?.value ?? "", config.sessionKeys, Date.now());
    expect(opened.ok && opened.value.data.rt).toBe("r");
  });

  it("uses the plain name on http://localhost and clears with maxAge 0", async () => {
    arrange(
      productionEnv({ NODE_ENV: "development", TENSHI_FRONTEND_ORIGIN: "http://localhost:3001" }),
    );
    await write.writeSessionCookie(
      createSessionData({ accessToken: "a", refreshToken: "r" }, Date.now()),
    );
    expect(jar.get("tenshi_session")?.options.secure).toBe(false);
    await write.clearSessionCookie();
    expect(jar.get("tenshi_session")).toMatchObject({ value: "", options: { maxAge: 0 } });
  });

  it("remembers for a day that the session was closed from this browser, until a new one starts", async () => {
    arrange();
    const data = createSessionData({ accessToken: "a", refreshToken: "r" }, Date.now());
    await write.writeSessionCookie(data);
    expect(jar.has("__Host-tenshi_signed_out")).toBe(false);
    expect(await write.closedHere()).toBe(false);
    await write.clearSessionCookie();
    expect(jar.get("__Host-tenshi_signed_out")).toMatchObject({
      value: "1",
      options: { httpOnly: true, secure: true, maxAge: 86_400 },
    });
    expect(await write.closedHere()).toBe(true);
    await write.writeSessionCookie(data);
    expect(jar.get("__Host-tenshi_signed_out")).toMatchObject({
      value: "",
      options: { maxAge: 0 },
    });
    expect(await write.closedHere()).toBe(false);
  });

  it("keeps the 2FA challenge sealed for five minutes and reads it back", async () => {
    arrange();
    expect(await write.readChallengeCookie()).toBeNull();
    await write.writeChallengeCookie({ challenge: "c-1", returnTo: "/app" });
    expect(jar.get("__Host-tenshi_2fa")?.options.maxAge).toBe(300);
    expect(jar.get("__Host-tenshi_2fa")?.value).not.toContain("c-1");
    expect(await write.readChallengeCookie()).toEqual({ challenge: "c-1", returnTo: "/app" });
    await write.clearChallengeCookie();
    expect(await write.readChallengeCookie()).toBeNull();
  });

  it("ignores a challenge cookie that does not open", async () => {
    arrange();
    jar.set("__Host-tenshi_2fa", { value: "garbage", options: {} });
    expect(await write.readChallengeCookie()).toBeNull();
  });

  it("writes the language and theme cookies readable by the page, for a year", async () => {
    arrange();
    await write.writeLocaleCookie("es");
    await write.writeThemeCookie("dark");
    expect(jar.get("tenshi_locale")).toMatchObject({
      value: "es",
      options: { httpOnly: false, sameSite: "lax", secure: true, maxAge: 31_536_000 },
    });
    expect(jar.get("tenshi_theme")?.value).toBe("dark");
  });

  it("keeps the theme of the account, but “system” does not hide the one of the app on a new browser", async () => {
    arrange();
    await write.keepThemeOfAccount("system");
    expect(jar.has("tenshi_theme")).toBe(false);
    await write.keepThemeOfAccount("dark");
    expect(jar.get("tenshi_theme")?.value).toBe("dark");
    await write.keepThemeOfAccount("system");
    expect(jar.get("tenshi_theme")?.value).toBe("system");
  });
});

describe("the mark of a social sign-in", () => {
  const state = "abcdefghijklmnopqrstuvwxyz012345";
  it("keeps the client state and the page, for ten minutes, httpOnly, and works once", async () => {
    arrange();
    await write.writeOAuthPending({ kind: "login", clientState: state, returnTo: "/welcome" });
    expect(jar.get("__Host-tenshi_oauth")?.options).toMatchObject({
      httpOnly: true,
      sameSite: "lax",
      maxAge: 600,
    });
    expect(await write.consumeOAuthPending()).toEqual({
      kind: "login",
      clientState: state,
      returnTo: "/welcome",
    });
    expect(jar.get("__Host-tenshi_oauth")?.options).toMatchObject({ maxAge: 0 });
    jar.delete("__Host-tenshi_oauth");
    expect(await write.consumeOAuthPending()).toBeNull();
  });

  it("remembers a link without data", async () => {
    arrange();
    await write.writeOAuthPending({ kind: "link" });
    expect(await write.consumeOAuthPending()).toEqual({ kind: "link" });
  });

  it("reads only what it writes: a bad state, a page outside the list or another shape is ignored", () => {
    expect(write.parseOAuthPending(JSON.stringify({ k: "login", s: "short" }))).toBeNull();
    expect(write.parseOAuthPending("1")).toBeNull();
    expect(write.parseOAuthPending("not json")).toBeNull();
    expect(write.parseOAuthPending(JSON.stringify({ k: "other" }))).toBeNull();
    expect(
      write.parseOAuthPending(JSON.stringify({ k: "login", s: state, r: "https://evil.example" })),
    ).toEqual({ kind: "login", clientState: state, returnTo: null });
  });
});
