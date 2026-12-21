import { describe, expect, it } from "vitest";
import { buildCsp } from "./csp";
import { HSTS_VALUE, PERMISSIONS_POLICY, buildSecurityHeaders } from "./headers";
import { clientIpFrom } from "./client-ip";
import { generateNonce } from "./nonce";
import { checkOrigin, guardRouteHandler } from "./origin";
import { buildSignInPath, safeReturnTo } from "./return-to";

describe("buildCsp", () => {
  it("is exactly the production policy of the spec", () => {
    expect(buildCsp({ nonce: "abc" })).toBe(
      "default-src 'self'; script-src 'self' 'nonce-abc' 'strict-dynamic'; style-src 'self' 'nonce-abc'; style-src-attr 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self'; manifest-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'",
    );
  });

  it("adds upgrade-insecure-requests only when asked", () => {
    expect(
      buildCsp({ nonce: "n", upgradeInsecure: true }).endsWith("; upgrade-insecure-requests"),
    ).toBe(true);
  });

  it("allows eval, inline styles and the hot-reload socket only in development", () => {
    const development = buildCsp({ nonce: "n", development: true });
    expect(development).toContain("'strict-dynamic' 'unsafe-eval'");
    expect(development).toContain("style-src 'self' 'unsafe-inline'");
    expect(development).toContain("connect-src 'self' ws://localhost:* ws://127.0.0.1:*");
    expect(buildCsp({ nonce: "n" })).not.toContain("unsafe-eval");
  });
});

describe("buildSecurityHeaders", () => {
  it("returns every header of the spec for a secure production origin", () => {
    const headers = buildSecurityHeaders({ nonce: "n", production: true, secureOrigin: true });
    expect(headers).toEqual({
      "Content-Security-Policy": buildCsp({ nonce: "n", upgradeInsecure: true }),
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "Referrer-Policy": "strict-origin-when-cross-origin",
      "Permissions-Policy": PERMISSIONS_POLICY,
      "Cross-Origin-Opener-Policy": "same-origin",
      "Cross-Origin-Resource-Policy": "same-origin",
      "Strict-Transport-Security": HSTS_VALUE,
    });
    expect(HSTS_VALUE).toBe("max-age=63072000; includeSubDomains");
  });

  it("has an exact Permissions-Policy", () => {
    expect(PERMISSIONS_POLICY).toBe(
      "accelerometer=(), autoplay=(), browsing-topics=(), camera=(), display-capture=(), geolocation=(), gyroscope=(), magnetometer=(), microphone=(), payment=(), usb=()",
    );
  });

  it("skips HSTS on http and in development", () => {
    expect(
      "Strict-Transport-Security" in
        buildSecurityHeaders({ nonce: "n", production: true, secureOrigin: false }),
    ).toBe(false);
    const development = buildSecurityHeaders({ nonce: "n", production: false, secureOrigin: true });
    expect("Strict-Transport-Security" in development).toBe(false);
    expect(development["Content-Security-Policy"]).toContain("unsafe-eval");
  });
});

describe("generateNonce", () => {
  it("is different every time and long enough", () => {
    const first = generateNonce();
    expect(first).not.toBe(generateNonce());
    expect(Buffer.from(first, "base64")).toHaveLength(16);
  });
});

describe("checkOrigin", () => {
  const options = { expectedOrigin: "https://app.example.com", production: true };
  const good = { method: "POST", origin: "https://app.example.com", secFetchSite: "same-origin" };

  it("allows a same-origin POST", () => {
    expect(checkOrigin(good, options)).toEqual({ allowed: true });
    expect(checkOrigin({ ...good, method: "post" }, options)).toEqual({ allowed: true });
  });

  it("refuses other methods with 405", () => {
    expect(checkOrigin({ ...good, method: "GET" }, options)).toEqual({
      allowed: false,
      status: 405,
      reason: "method",
    });
    expect(checkOrigin({ ...good, method: "PATCH" }, options)).toMatchObject({ status: 405 });
  });

  it("takes the one method a route names instead of POST (the parts of an upload)", () => {
    const patch = { ...options, method: "PATCH" as const };
    expect(checkOrigin({ ...good, method: "PATCH" }, patch)).toEqual({ allowed: true });
    expect(checkOrigin(good, patch)).toMatchObject({ status: 405 });
    expect(
      checkOrigin({ ...good, method: "PATCH", origin: "https://evil.example.com" }, patch),
    ).toMatchObject({
      status: 403,
    });
    const refused = guardRouteHandler(
      new Request("https://app.example.com/x", { method: "PUT" }),
      patch,
    );
    expect(refused?.headers.get("allow")).toBe("PATCH");
  });

  it("refuses another or missing Origin with 403", () => {
    expect(checkOrigin({ ...good, origin: "https://evil.example.com" }, options)).toEqual({
      allowed: false,
      status: 403,
      reason: "origin",
    });
    expect(checkOrigin({ ...good, origin: null }, options)).toEqual({
      allowed: false,
      status: 403,
      reason: "origin",
    });
  });

  it("requires Sec-Fetch-Site same-origin, and a missing header is refused only in production", () => {
    expect(checkOrigin({ ...good, secFetchSite: "cross-site" }, options)).toEqual({
      allowed: false,
      status: 403,
      reason: "fetch_site",
    });
    expect(checkOrigin({ ...good, secFetchSite: "same-site" }, options).allowed).toBe(false);
    expect(checkOrigin({ ...good, secFetchSite: null }, options)).toEqual({
      allowed: false,
      status: 403,
      reason: "fetch_site",
    });
    expect(checkOrigin({ ...good, secFetchSite: null }, { ...options, production: false })).toEqual(
      { allowed: true },
    );
  });
});

describe("guardRouteHandler", () => {
  const options = { expectedOrigin: "https://app.example.com", production: true };
  const request = (method: string, headers: Record<string, string>) =>
    new Request("https://app.example.com/api/x", { method, headers });

  it("lets a good request through", () => {
    expect(
      guardRouteHandler(
        request("POST", { origin: "https://app.example.com", "sec-fetch-site": "same-origin" }),
        options,
      ),
    ).toBeNull();
  });

  it("answers 403 without a body, and 405 with Allow", async () => {
    const forbidden = guardRouteHandler(
      request("POST", { origin: "https://evil.example.com" }),
      options,
    );
    expect(forbidden?.status).toBe(403);
    expect(await forbidden?.text()).toBe("");
    const method = guardRouteHandler(request("GET", {}), options);
    expect(method?.status).toBe(405);
    expect(method?.headers.get("allow")).toBe("POST");
  });
});

describe("safeReturnTo", () => {
  it("keeps paths of the allow-listed areas with their query", () => {
    expect(safeReturnTo("/app")).toBe("/app");
    expect(safeReturnTo("/platform/users?page=2&q=a")).toBe("/platform/users?page=2&q=a");
    expect(safeReturnTo("/org/members/5")).toBe("/org/members/5");
    // A link of an email: the page it opens goes in the query, with its slashes written either way
    for (const to of ["/reports/7%3Fperiod%3Dtoday", "%2Freports%2F7"])
      expect(safeReturnTo(`/open?company=3&to=${to}`)).toBe(`/open?company=3&to=${to}`);
    expect(safeReturnTo("/account")).toBe("/account");
  });

  it("falls back for anything else", () => {
    const bad = [
      null,
      undefined,
      "",
      "app",
      "//evil.example.com",
      "///evil.example.com",
      "https://evil.example.com/app",
      "javascript:alert(1)",
      "/\\evil.example.com",
      "/app\\x",
      "/app%2f%2fevil",
      "/app%5cevil",
      "/app%00",
      "/app/../admin",
      "/app/./x",
      "/application",
      "/other",
      "/app x",
      "/app\n",
      `/app/${"a".repeat(600)}`,
      "/app/%0d%0a",
      "/\u0000app",
    ];
    for (const value of bad) expect(safeReturnTo(value)).toBe("/app");
    expect(safeReturnTo("/other", "/x")).toBe("/x");
  });

  it("refuses an unparseable path and supports other prefixes", () => {
    expect(safeReturnTo("/app?x=%", "/z")).toBe("/app?x=%");
    expect(safeReturnTo("/docs/a", "/z", ["/docs"])).toBe("/docs/a");
  });

  it("keeps the page a link of an email was going to, with its company", () => {
    const link = "/open?company=7&to=/reports/team%3Fperiod%3Dlast_month";
    expect(safeReturnTo(link)).toBe(link);
    expect(safeReturnTo("/ai/chat/12")).toBe("/ai/chat/12");
    expect(safeReturnTo("/schedules?new=task:write-email")).toBe("/schedules?new=task:write-email");
    expect(safeReturnTo("/opener")).toBe("/app");
  });

  it("builds the sign-in path", () => {
    expect(buildSignInPath("/app/x?y=1")).toBe("/sign-in?returnTo=%2Fapp%2Fx%3Fy%3D1");
    expect(buildSignInPath("https://evil.example.com")).toBe("/sign-in");
    expect(buildSignInPath(null)).toBe("/sign-in");
  });

  it("keeps the address of the sign-in page for a request that arrives late from the page that was left", () => {
    expect(buildSignInPath("/sign-in?returnTo=%2Faccount")).toBe("/sign-in?returnTo=%2Faccount");
    expect(buildSignInPath("/sign-in?support=ended")).toBe("/sign-in?support=ended");
    expect(buildSignInPath("/sign-in")).toBe("/sign-in");
    expect(buildSignInPath("/sign-in?returnTo=\nx")).toBe("/sign-in");
  });
});

describe("clientIpFrom", () => {
  const headers = (value: string | null) => ({ get: () => value });
  it("takes the first valid entry", () => {
    expect(clientIpFrom(headers("203.0.113.5"))).toBe("203.0.113.5");
    expect(clientIpFrom(headers("2001:db8::1"))).toBe("2001:db8::1");
  });
  it("ignores missing or invalid values", () => {
    expect(clientIpFrom(headers(null))).toBeUndefined();
    expect(clientIpFrom(headers("1.1.1.1, evil"))).toBeUndefined();
    expect(clientIpFrom(headers(""))).toBeUndefined();
  });

  it("ignores an entry forged by the client: it takes the one the trusted proxy appended", () => {
    expect(clientIpFrom(headers("6.6.6.6, 203.0.113.5"))).toBe("203.0.113.5");
    expect(clientIpFrom(headers("6.6.6.6, 7.7.7.7, 203.0.113.5"), 1)).toBe("203.0.113.5");
  });

  it("counts the configured hops from the right", () => {
    const chain = headers("6.6.6.6, 203.0.113.5, 10.0.0.1");
    expect(clientIpFrom(chain, 2)).toBe("203.0.113.5");
    expect(clientIpFrom(chain, 3)).toBe("6.6.6.6");
    expect(clientIpFrom(chain, 4)).toBeUndefined();
  });

  it("forwards nothing with 0 hops or an invalid value", () => {
    const chain = headers("203.0.113.5");
    expect(clientIpFrom(chain, 0)).toBeUndefined();
    expect(clientIpFrom(chain, -1)).toBeUndefined();
    expect(clientIpFrom(chain, 1.5)).toBeUndefined();
    expect(clientIpFrom(chain, Number.NaN)).toBeUndefined();
  });
});
