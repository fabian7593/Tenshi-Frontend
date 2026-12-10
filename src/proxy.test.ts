import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { productionEnv } from "../test/helpers";
import { resetConfigForTests } from "./lib/config/server";
import { resetTenshiForTests } from "./lib/tenshi/server";
import { config, proxy } from "./proxy";

afterEach(() => {
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
});

describe("proxy", () => {
  it("adds the nonce and the headers with the real configuration", async () => {
    for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
    const visit = () =>
      new NextRequest("https://app.example.com/", { headers: { host: "app.example.com" } });
    const first = await proxy(visit());
    const second = await proxy(visit());
    const nonce = (response: Response) =>
      /'nonce-([^']+)'/.exec(response.headers.get("content-security-policy") ?? "")?.[1];
    expect(nonce(first)).toBeTruthy();
    expect(nonce(first)).not.toBe(nonce(second));
  });

  it("renews through the backend with the API key and a request id", async () => {
    const env = productionEnv();
    for (const [name, value] of Object.entries(env)) vi.stubEnv(name, value);
    const seen: { url: string; headers: Headers; body: string }[] = [];
    const original = globalThis.fetch;
    const { createSessionData, sealSession } = await import("./lib/session/payload");
    const { parseEnvironment } = await import("./lib/config/schema");
    const { fakeJwt } = await import("../test/helpers");
    const parsed = parseEnvironment(env);
    if (!parsed.ok) throw new Error("bad env");
    const fresh = fakeJwt({ exp: Math.floor(Date.now() / 1000) + 900 });
    globalThis.fetch = vi.fn((input: URL | string, init?: RequestInit) => {
      seen.push({
        url: String(input),
        headers: new Headers(init?.headers),
        body: typeof init?.body === "string" ? init.body : "",
      });
      return Promise.resolve(
        Response.json({
          status: { id: 1, message: "ok", http_code: 200 },
          data: { access_token: fresh, refresh_token: "new-refresh" },
        }),
      );
    }) as unknown as typeof fetch;
    try {
      const data = createSessionData(
        {
          accessToken: fakeJwt({ exp: Math.floor(Date.now() / 1000) + 5 }),
          refreshToken: "old-refresh",
        },
        Date.now(),
      );
      const cookie = sealSession(data, parsed.config.sessionKeys, Date.now());
      const response = await proxy(
        new NextRequest("https://app.example.com/app", {
          headers: { host: "app.example.com", cookie: `__Host-tenshi_session=${cookie}` },
        }),
      );
      expect(seen[0]?.url).toBe("http://backend.internal:3000/auth/refresh_token");
      expect(seen[0]?.headers.get("x-api-key")).toBe(env.TENSHI_API_KEY);
      expect(seen[0]?.headers.get("x-request-id")).toBeTruthy();
      expect(seen[0]?.body).toBe('{"refresh_token":"old-refresh"}');
      expect(
        response.headers.getSetCookie().some((line) => line.startsWith("__Host-tenshi_session=")),
      ).toBe(true);
    } finally {
      globalThis.fetch = original;
    }
  });

  it("skips static files in its matcher", () => {
    expect(config.matcher[0]).toContain("_next/static");
  });
});
