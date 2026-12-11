import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { fakeJwt, productionEnv } from "../../../test/helpers";
import { parseEnvironment, type WebConfig } from "../config/schema";
import { createSessionData, openSession, sealSession, SESSION_LIMITS } from "../session/payload";
import { createRenewer, type RefreshFunction } from "../session/renew";
import { acceptedHost, sealSiteHost, SITE_HEADER, type Site } from "../site";
import { handleProxy, MISSING_PATH, NOT_READY_PATH, UNAVAILABLE_PATH } from "./handler";

const clock = 1_700_000_000_000;
const parsed = parseEnvironment(productionEnv());
if (!parsed.ok) throw new Error("test environment is not valid");
const config: WebConfig = parsed.config;
const devParsed = parseEnvironment({
  ...productionEnv(),
  NODE_ENV: "development",
  TENSHI_FRONTEND_ORIGIN: "http://localhost:3001",
});
if (!devParsed.ok) throw new Error("test environment is not valid");

const tokens = (n: number, expIn = 900) => ({
  accessToken: fakeJwt({ exp: Math.floor(clock / 1000) + expIn, sid: "s" }),
  refreshToken: `r${n}`,
});
const sealed = (data = createSessionData(tokens(0), clock, "es")) =>
  sealSession(data, config.sessionKeys, clock);

function run(
  init: {
    path?: string;
    headers?: Record<string, string>;
    cookie?: string;
    refresh?: RefreshFunction;
    config?: WebConfig;
    providers?: () => Promise<{ name: string; flows: string[] }[]>;
    site?: Site;
    method?: string;
  } = {},
) {
  const refresh =
    init.refresh ?? vi.fn<RefreshFunction>().mockResolvedValue({ kind: "ok", ...tokens(1) });
  const headers = new Headers(init.headers);
  if (init.cookie !== undefined) headers.set("cookie", init.cookie);
  const request = new NextRequest(`https://app.example.com${init.path ?? "/app"}`, {
    headers,
    method: init.method ?? "GET",
  });
  const { site } = init;
  const used = init.config ?? config;
  return {
    refresh,
    response: handleProxy(request, {
      config: used,
      renewer: createRenewer({ refresh, now: () => clock }),
      now: () => clock,
      nonce: () => "NONCE",
      ...(init.providers === undefined ? {} : { providers: init.providers }),
      ...(site === undefined ? {} : { site: () => Promise.resolve(site) }),
    }),
  };
}

const setCookies = (response: Response) => response.headers.getSetCookie();

describe("security headers and nonce", () => {
  it("sets every header, the CSP with the nonce, and forwards the nonce to the page", async () => {
    const response = await run().response;
    expect(response.headers.get("content-security-policy")).toContain("'nonce-NONCE'");
    expect(response.headers.get("x-frame-options")).toBe("DENY");
    expect(response.headers.get("strict-transport-security")).toContain("max-age=63072000");
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe("NONCE");
    expect(response.headers.get("x-middleware-request-x-tenshi-return-to")).toBe("/app");
    expect(response.headers.get("x-middleware-request-content-security-policy")).toContain(
      "'nonce-NONCE'",
    );
  });

  it("drops headers that only the proxy may set", async () => {
    const response = await run({
      path: "/app?x=1",
      headers: {
        "x-nonce": "forged",
        "x-tenshi-return-to": "https://evil.example.com",
        "x-middleware-subrequest": "middleware",
      },
    }).response;
    expect(response.headers.get("x-middleware-request-x-nonce")).toBe("NONCE");
    expect(response.headers.get("x-middleware-request-x-tenshi-return-to")).toBe("/app?x=1");
    expect(response.headers.get("x-middleware-request-x-middleware-subrequest")).toBeNull();
  });

  it("uses the development policy on a development configuration", async () => {
    const response = await run({ config: devParsed.config }).response;
    expect(response.headers.get("content-security-policy")).toContain("unsafe-eval");
    expect(response.headers.get("strict-transport-security")).toBeNull();
  });
});

describe("session", () => {
  it("does nothing without a cookie", async () => {
    const { response, refresh } = run();
    const result = await response;
    expect(setCookies(result).some((line) => line.startsWith("__Host-tenshi_session"))).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("leaves a fresh session alone", async () => {
    const { response, refresh } = run({ cookie: `__Host-tenshi_session=${sealed()}` });
    expect(
      setCookies(await response).some((line) => line.startsWith("__Host-tenshi_session")),
    ).toBe(false);
    expect(refresh).not.toHaveBeenCalled();
  });

  it("never forwards an IP written by the client (leftmost entries of X-Forwarded-For)", async () => {
    const data = createSessionData(tokens(0, 30), clock, "es");
    const { response, refresh } = run({
      cookie: `__Host-tenshi_session=${sealed(data)}`,
      headers: { "x-forwarded-for": "6.6.6.6, 203.0.113.4" },
    });
    await response;
    expect(refresh).toHaveBeenCalledWith("r0", { clientIp: "203.0.113.4" });
  });

  it("renews an access token with less than 60 seconds left and sets the new cookie, also for the page", async () => {
    const data = createSessionData(tokens(0, 30), clock, "es");
    const { response, refresh } = run({
      cookie: `a=1; __Host-tenshi_session=${sealed(data)}`,
      headers: { "x-forwarded-for": "203.0.113.4" },
    });
    const result = await response;
    expect(refresh).toHaveBeenCalledWith("r0", { clientIp: "203.0.113.4" });
    const line = setCookies(result).find((entry) => entry.startsWith("__Host-tenshi_session="));
    expect(line).toMatch(/HttpOnly/i);
    expect(line).toMatch(/SameSite=lax/i);
    expect(line).toMatch(/Secure/i);
    expect(line).toMatch(/Path=\//);
    expect(line).not.toMatch(/Domain/i);
    const value = /__Host-tenshi_session=([^;]+)/.exec(line ?? "")?.[1] ?? "";
    const opened = openSession(decodeURIComponent(value), config.sessionKeys, clock);
    expect(opened.ok && opened.value.data.rt).toBe("r1");
    const forwarded = result.headers.get("x-middleware-request-cookie") ?? "";
    expect(forwarded).toContain("a=1");
    expect(forwarded).toContain(`__Host-tenshi_session=${decodeURIComponent(value)}`);
  });

  it("two requests at once make one call to the backend", async () => {
    const data = createSessionData(tokens(0, 30), clock);
    const refresh = vi.fn<RefreshFunction>().mockResolvedValue({ kind: "ok", ...tokens(1) });
    const renewer = createRenewer({ refresh, now: () => clock });
    const make = () =>
      handleProxy(
        new NextRequest("https://app.example.com/app", {
          headers: { cookie: `__Host-tenshi_session=${sealed(data)}` },
        }),
        {
          config,
          renewer,
          now: () => clock,
          nonce: () => "N",
        },
      );
    await Promise.all([make(), make()]);
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("ends the session when the backend refuses: the cookie is cleared and removed from the request", async () => {
    const data = createSessionData(tokens(0, 30), clock);
    const result = await run({
      cookie: `__Host-tenshi_session=${sealed(data)}; a=1`,
      refresh: () => Promise.resolve({ kind: "rejected" }),
    }).response;
    expect(setCookies(result).find((line) => line.startsWith("__Host-tenshi_session="))).toMatch(
      /Max-Age=0/i,
    );
    expect(result.headers.get("x-middleware-request-cookie")).toBe("a=1");
  });

  it.each([
    ["organization_suspended", "suspended"],
    ["organization_closed", "closed"],
  ] as const)(
    "sends a page to the sign-in with the reason when the company was %s",
    async (reason, notice) => {
      const data = createSessionData(tokens(0, 30), clock);
      const result = await run({
        cookie: `__Host-tenshi_session=${sealed(data)}`,
        refresh: () => Promise.resolve({ kind: "rejected", reason }),
      }).response;
      expect(result.status).toBe(303);
      expect(result.headers.get("location")?.endsWith(`/sign-in?support=${notice}`)).toBe(true);
      expect(setCookies(result).find((line) => line.startsWith("__Host-tenshi_session="))).toMatch(
        /Max-Age=0/i,
      );
      expect(result.headers.get("x-frame-options")).toBe("DENY");
    },
  );

  it("only clears the session, with no redirect, for a call that is not a page", async () => {
    const data = createSessionData(tokens(0, 30), clock);
    const result = await run({
      path: "/api/health",
      cookie: `__Host-tenshi_session=${sealed(data)}`,
      refresh: () => Promise.resolve({ kind: "rejected", reason: "organization_suspended" }),
    }).response;
    expect(result.status).toBe(200);
    expect(result.headers.get("location")).toBeNull();
    // The reason waits for the next sign-in page, for five minutes
    expect(setCookies(result).find((line) => line.startsWith("__Host-tenshi_ended="))).toMatch(
      /^__Host-tenshi_ended=suspended;.*Max-Age=300/i,
    );
  });

  it("sends the next sign-in page to the reason a call that was not a page left, once", async () => {
    const left = await run({ path: "/sign-in", cookie: "__Host-tenshi_ended=paused" }).response;
    expect(left.status).toBe(303);
    expect(left.headers.get("location")).toBe("https://app.example.com/sign-in?support=paused");
    expect(setCookies(left).find((line) => line.startsWith("__Host-tenshi_ended="))).toMatch(
      /Max-Age=0/i,
    );
    // The page that already says it, another page, a call and a made-up value go on as usual
    const told = await run({
      path: "/sign-in?support=paused",
      cookie: "__Host-tenshi_ended=paused",
    }).response;
    expect(told.headers.get("location")).toBeNull();
    expect(
      (await run({ path: "/app", cookie: "__Host-tenshi_ended=paused" }).response).status,
    ).toBe(200);
    const call = run({ path: "/sign-in", method: "POST", cookie: "__Host-tenshi_ended=paused" });
    expect((await call.response).headers.get("location")).toBeNull();
    const forged = await run({ path: "/sign-in", cookie: "__Host-tenshi_ended=https://evil.test" })
      .response;
    expect(forged.headers.get("location")).toBeNull();
  });

  it("keeps the session when the backend is down", async () => {
    const data = createSessionData(tokens(0, 30), clock);
    const result = await run({
      cookie: `__Host-tenshi_session=${sealed(data)}`,
      refresh: () => Promise.resolve({ kind: "unavailable" }),
    }).response;
    expect(setCookies(result).some((line) => line.startsWith("__Host-tenshi_session"))).toBe(false);
  });

  it("clears a cookie that does not open (tampered or expired)", async () => {
    const result = await run({ cookie: "__Host-tenshi_session=garbage" }).response;
    expect(setCookies(result).find((line) => line.startsWith("__Host-tenshi_session="))).toMatch(
      /Max-Age=0/i,
    );
  });

  it("ends a session past the idle cap", async () => {
    const data = createSessionData(tokens(0), clock - SESSION_LIMITS.idleSeconds * 1000 + 1000);
    const old = sealSession(
      { ...data, seen: clock - SESSION_LIMITS.idleSeconds * 1000 + 1000 },
      config.sessionKeys,
      clock - 10_000,
    );
    const result = await handleProxy(
      new NextRequest("https://app.example.com/app", {
        headers: { cookie: `__Host-tenshi_session=${old}` },
      }),
      {
        config,
        renewer: createRenewer({ refresh: vi.fn(), now: () => clock + 2000 }),
        now: () => clock + 2000,
        nonce: () => "N",
      },
    );
    expect(result.headers.getSetCookie().some((line) => /Max-Age=0/i.test(line))).toBe(true);
  });

  it("writes the activity mark again after a few minutes, and re-seals a cookie of an old key", async () => {
    const data = {
      ...createSessionData(tokens(0), clock),
      seen: clock - SESSION_LIMITS.touchEverySeconds * 1000,
    };
    const result = await run({ cookie: `__Host-tenshi_session=${sealed(data)}` }).response;
    expect(setCookies(result).some((line) => line.startsWith("__Host-tenshi_session="))).toBe(true);

    const rotatedKeys = [config.sessionKeys[1] ?? config.sessionKeys[0]!];
    const oldCookie = sealSession(createSessionData(tokens(0), clock), rotatedKeys, clock);
    const second = await run({ cookie: `__Host-tenshi_session=${oldCookie}` }).response;
    expect(setCookies(second).some((line) => line.startsWith("__Host-tenshi_session="))).toBe(true);
  });

  it("uses the plain cookie name on an http origin", async () => {
    const httpConfig = devParsed.config;
    const data = createSessionData(tokens(0, 30), clock);
    const cookie = sealSession(data, httpConfig.sessionKeys, clock);
    const result = await run({ config: httpConfig, cookie: `tenshi_session=${cookie}` }).response;
    const line = setCookies(result).find((entry) => entry.startsWith("tenshi_session="));
    expect(line).toBeDefined();
    expect(line).not.toMatch(/Secure/i);
  });
});

describe("locale cookie", () => {
  it("sets the cookie from Accept-Language and leaves a matching one alone", async () => {
    const first = await run({ headers: { "accept-language": "es-CR,es;q=0.9" } }).response;
    expect(setCookies(first).find((line) => line.startsWith("tenshi_locale="))).toMatch(
      /^tenshi_locale=es;.*Max-Age=31536000/i,
    );
    const second = await run({ cookie: "tenshi_locale=es", headers: { "accept-language": "es" } })
      .response;
    expect(setCookies(second).some((line) => line.startsWith("tenshi_locale="))).toBe(false);
  });

  it("makes the preference of the user win over the cookie", async () => {
    const result = await run({ cookie: `tenshi_locale=en; __Host-tenshi_session=${sealed()}` })
      .response;
    expect(setCookies(result).find((line) => line.startsWith("tenshi_locale="))).toMatch(
      /^tenshi_locale=es/,
    );
  });

  it("defaults to English", async () => {
    const result = await run().response;
    expect(setCookies(result).find((line) => line.startsWith("tenshi_locale="))).toMatch(
      /^tenshi_locale=en/,
    );
  });
});

describe("the site of the request", () => {
  const company: Site = {
    kind: "company",
    origin: "https://app.acme.com",
    host: "app.acme.com",
    organizationId: "7",
    slug: "acme",
    brand: { displayName: "Acme", logoSrc: null, accent: null, hidePoweredBy: true },
  };
  const rewrittenTo = (response: Response) => {
    const value = response.headers.get("x-middleware-rewrite");
    return value === null ? null : new URL(value).pathname;
  };

  it("passes the accepted host to the page, sealed, and to the origin check of the Server Actions", async () => {
    const result = await run({
      site: company,
      headers: { [SITE_HEADER]: "forged", "x-forwarded-host": "evil.example.com" },
    }).response;
    expect(rewrittenTo(result)).toBeNull();
    expect(result.headers.get("x-middleware-request-x-forwarded-host")).toBe("app.acme.com");
    const sealedHost = result.headers.get(`x-middleware-request-${SITE_HEADER}`);
    expect(
      acceptedHost(new Headers({ host: "localhost:3001", [SITE_HEADER]: sealedHost ?? "" }), {
        hops: 1,
        keys: config.sessionKeys,
        now: clock,
      }),
    ).toBe("app.acme.com");
    // The host of the company never goes back to the browser in a header of the answer
    expect(result.headers.get(SITE_HEADER)).toBeNull();
  });

  it("leaves the main address as it was, and drops a forged copy of the header", async () => {
    const result = await run({
      site: { kind: "main", origin: config.origin },
      headers: { [SITE_HEADER]: "forged" },
    }).response;
    expect(result.headers.get(`x-middleware-request-${SITE_HEADER}`)).toBeNull();
    expect(result.headers.get("x-middleware-request-x-forwarded-host")).toBeNull();
    expect(result.headers.get("strict-transport-security")).toContain("includeSubDomains");
  });

  it("decides nothing about the names under the domain of a company", async () => {
    const result = await run({ site: company }).response;
    expect(result.headers.get("strict-transport-security")).toBe("max-age=63072000");
  });

  it("never opens the policy of the content at the domain of a company", async () => {
    const result = await run({ site: company }).response;
    const main = await run().response;
    expect(result.headers.get("content-security-policy")).toBe(
      main.headers.get("content-security-policy"),
    );
    expect(result.headers.get("content-security-policy")).not.toContain("acme");
  });

  it.each(["/pricing", "/platform", "/platform/users", "/o/other/sign-in", "/oauth/google/start"])(
    "answers the usual 404 to %s at the domain of a company",
    async (path) => {
      const { response, refresh } = run({
        site: company,
        path,
        cookie: `__Host-tenshi_session=${sealed(createSessionData(tokens(0, 30), clock))}`,
      });
      const result = await response;
      expect(rewrittenTo(result)).toBe(MISSING_PATH);
      expect(result.headers.get("x-frame-options")).toBe("DENY");
      expect(result.headers.get("cache-control")).toBe("no-store");
      expect(refresh).not.toHaveBeenCalled();
      expect(setCookies(result)).toEqual([]);
    },
  );

  it("shows the neutral page at an address that is nobody's, and writes no cookie there", async () => {
    for (const path of ["/", "/sign-in", "/pricing", "/platform"]) {
      const result = await run({ site: { kind: "unknown" }, path }).response;
      expect(rewrittenTo(result)).toBe(NOT_READY_PATH);
      expect(setCookies(result)).toEqual([]);
    }
  });

  it("shows the error page when nobody can say whose address it is", async () => {
    const result = await run({ site: { kind: "unavailable" } }).response;
    expect(rewrittenTo(result)).toBe(UNAVAILABLE_PATH);
  });

  it.each([
    [{ kind: "unknown" }, 404],
    [{ kind: "unavailable" }, 503],
  ] as const)("runs no action nor route at an address that is %j", async (site, status) => {
    const action = await run({ site, method: "POST" }).response;
    expect(action.status).toBe(status);
    expect(await action.text()).toBe("");
    expect(rewrittenTo(action)).toBeNull();
    const route = await run({ site, path: "/api/anything" }).response;
    expect(route.status).toBe(status);
  });

  it("runs no action through a page that does not exist at the domain of a company", async () => {
    const result = await run({ site: company, path: "/pricing", method: "POST" }).response;
    expect(result.status).toBe(404);
  });

  it("answers the health check and the padlock question at any address, without asking whose it is", async () => {
    const site = vi.fn();
    for (const path of ["/api/health", "/api/tls/allowed?domain=app.acme.com"]) {
      const result = await handleProxy(new NextRequest(`https://web:3001${path}`), {
        config,
        renewer: createRenewer({ refresh: vi.fn() }),
        now: () => clock,
        nonce: () => "N",
        site,
      });
      expect(result.status).toBe(200);
    }
    expect(site).not.toHaveBeenCalled();
  });

  it("runs the route that moves a session only for the browser, never for a redirect asked from inside", async () => {
    const path = "/site-access";
    const cookie = `__Host-tenshi_session=${sealed(createSessionData(tokens(0, 30), clock))}`;
    const inside = sealSiteHost("app.acme.com", { keys: config.sessionKeys, now: clock });
    const first = run({ site: company, path, cookie, headers: { [SITE_HEADER]: inside } });
    const answer = await first.response;
    expect(answer.status).toBe(204);
    expect(setCookies(answer)).toEqual([]);
    expect(first.refresh).not.toHaveBeenCalled();
    // A copy a visitor made up is not from inside: the route runs as always
    const visitor = await run({ site: company, path, headers: { [SITE_HEADER]: "forged" } })
      .response;
    expect(visitor.status).toBe(200);
    // And any other page is drawn for the redirect, as Next.js wants
    const page = await run({ site: company, path: "/app", headers: { [SITE_HEADER]: inside } })
      .response;
    expect(page.status).toBe(200);
  });

  it("keeps the person at the same address when their session ends with a reason", async () => {
    const data = createSessionData(tokens(0, 30), clock);
    const cookie = `__Host-tenshi_session=${sealed(data)}`;
    const refresh: RefreshFunction = () =>
      Promise.resolve({ kind: "rejected", reason: "organization_suspended" });
    const there = await run({ site: company, cookie, refresh }).response;
    expect(there.headers.get("location")).toBe("https://app.acme.com/sign-in?support=suspended");
    const here = await run({ cookie, refresh }).response;
    expect(here.headers.get("location")).toBe("https://app.example.com/sign-in?support=suspended");
  });
});

describe("the policy of the checkout routes", () => {
  const stripe = () => Promise.resolve([{ name: "stripe", flows: ["redirect", "embedded"] }]);
  const csp = async (
    path: string,
    providers?: () => Promise<{ name: string; flows: string[] }[]>,
  ) =>
    (await run({ path, ...(providers === undefined ? {} : { providers }) }).response).headers.get(
      "content-security-policy",
    );

  it("opens the domains of the provider on the checkout and the return page, and nowhere else", async () => {
    expect(await csp("/billing/checkout", stripe)).toContain("https://js.stripe.com");
    expect(await csp("/billing/return", stripe)).toContain("https://js.stripe.com");
    expect(await csp("/billing", stripe)).not.toContain("stripe");
    expect(await csp("/account", stripe)).not.toContain("stripe");
  });

  it("keeps the strict policy when the backend offers nothing to open, or cannot be asked", async () => {
    expect(await csp("/billing/checkout", () => Promise.resolve([]))).not.toContain("stripe");
    expect(await csp("/billing/checkout", () => Promise.reject(new Error("down")))).not.toContain(
      "frame-src",
    );
    expect(await csp("/billing/checkout")).not.toContain("frame-src");
  });
});
