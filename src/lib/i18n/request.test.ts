import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeJwt, productionEnv } from "../../../test/helpers";
import { parseEnvironment } from "../config/schema";
import { resetConfigForTests } from "../config/server";

const jar = new Map<string, string>();
const incoming = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: () =>
    Promise.resolve({
      get: (name: string) => (jar.has(name) ? { value: jar.get(name) } : undefined),
    }),
  headers: () => Promise.resolve({ get: (name: string) => incoming.get(name) ?? null }),
}));
vi.mock("next-intl/server", () => ({
  getRequestConfig: (factory: () => Promise<unknown>) => factory,
}));

const { default: requestConfig } = await import("./request");
const { createSessionData, sealSession } = await import("../session/payload");

type Resolved = { locale: string; messages: { common: { signIn: string } } };
const resolve = async () => await (requestConfig as unknown as () => Promise<Resolved>)();

beforeEach(() => {
  jar.clear();
  incoming.clear();
  resetConfigForTests();
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
});
afterEach(() => {
  vi.unstubAllEnvs();
});

describe("request configuration", () => {
  it("uses Accept-Language, then the cookie", async () => {
    incoming.set("accept-language", "es");
    expect((await resolve()).locale).toBe("es");
    jar.set("tenshi_locale", "en");
    expect((await resolve()).locale).toBe("en");
  });

  it("falls back to English", async () => {
    const result = await resolve();
    expect(result.locale).toBe("en");
    expect(result.messages.common.signIn).toBe("Sign in");
  });

  it("prefers the language saved in the session", async () => {
    const env = parseEnvironment(
      productionEnv({
        ...Object.fromEntries(Object.entries(process.env).filter(([k]) => k.startsWith("TENSHI_"))),
      }),
    );
    expect(env.ok).toBe(true);
    if (!env.ok) return;
    const data = createSessionData(
      { accessToken: fakeJwt({ exp: Math.floor(Date.now() / 1000) + 900 }), refreshToken: "r" },
      Date.now(),
      "es",
    );
    jar.set("__Host-tenshi_session", sealSession(data, env.config.sessionKeys, Date.now()));
    jar.set("tenshi_locale", "en");
    expect((await resolve()).locale).toBe("es");
    jar.set("__Host-tenshi_session", "garbage");
    expect((await resolve()).locale).toBe("en");
  });
});
