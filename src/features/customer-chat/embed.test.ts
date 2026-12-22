import { Script } from "node:vm";
import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../test/helpers";
import { parseEnvironment } from "@/lib/config/schema";
import { handleProxy } from "@/lib/proxy/handler";
import { buildCsp } from "@/lib/security/csp";
import { buildSecurityHeaders } from "@/lib/security/headers";
import { createRenewer, type RefreshFunction } from "@/lib/session/renew";
import { getPublicChat } from "./dal/visitor";
import { embedPolicyOf, forgetEmbed, forgetEmbedsForTests } from "./embed";
import { widgetResponse, widgetScript } from "./widget";

vi.mock("./dal/visitor", () => ({ getPublicChat: vi.fn() }));
const lookup = vi.mocked(getPublicChat);

const KEY = "cc_Q2hhdEZvckN1c3RvbWVyc0V4YW1wbGUx";
const WEBSITE = "https://shop.example.com";
const open = (origins: string[]) =>
  ({
    ok: true,
    value: {
      name: "Acme",
      greeting: null,
      color: null,
      maxMessageChars: 500,
      hostedPage: true,
      origins,
    },
  }) as const;
const page = (pathname: string, method = "GET") =>
  embedPolicyOf({ pathname, method, clientIp: "203.0.113.9" });

beforeEach(() => {
  forgetEmbedsForTests();
  lookup.mockReset();
});

describe("embedPolicyOf (the headers of the pages of the chat)", () => {
  it("lets every website load the script, and frame nothing", async () => {
    expect(await page("/c/widget.js")).toEqual({ frameAncestors: null, crossOrigin: true });
    expect(lookup).not.toHaveBeenCalled();
  });

  it("lets only the websites of the company frame its page", async () => {
    lookup.mockResolvedValue(open([WEBSITE]));
    expect(await page(`/c/${KEY}`)).toEqual({ frameAncestors: [WEBSITE], crossOrigin: false });
    expect(lookup).toHaveBeenCalledWith(KEY, "203.0.113.9");
  });

  it("keeps the strict headers anywhere else, and for the questions of the page", async () => {
    expect(await page("/org/customer-chat")).toBeNull();
    expect(await page("/c/not-a-key")).toBeNull();
    expect(await page(`/c/${KEY}`, "POST")).toBeNull();
    expect(lookup).not.toHaveBeenCalled();
  });

  it("asks the backend once a minute per chat", async () => {
    lookup.mockResolvedValue(open([WEBSITE]));
    await page(`/c/${KEY}`);
    await page(`/c/${KEY}`, "HEAD");
    expect(lookup).toHaveBeenCalledTimes(1);
  });

  it("frames nothing for a closed chat (kept), nor while the backend fails (not kept)", async () => {
    lookup.mockResolvedValueOnce({
      ok: false,
      error: {
        kind: "http",
        status: 503,
        requestId: "r",
        message: null,
        retryAfter: null,
        body: null,
      },
    });
    expect(await page(`/c/${KEY}`)).toEqual({ frameAncestors: [], crossOrigin: false });
    lookup.mockResolvedValueOnce({
      ok: false,
      error: {
        kind: "http",
        status: 404,
        requestId: "r",
        message: null,
        retryAfter: null,
        body: null,
      },
    });
    expect(await page(`/c/${KEY}`)).toEqual({ frameAncestors: [], crossOrigin: false });
    expect(await page(`/c/${KEY}`)).toEqual({ frameAncestors: [], crossOrigin: false });
    expect(lookup).toHaveBeenCalledTimes(2);
  });

  it("opens on a website from the first visit after the company saves it", async () => {
    lookup.mockResolvedValueOnce(open(["https://old.example.com"]));
    await page(`/c/${KEY}`);
    lookup.mockResolvedValueOnce(open([WEBSITE]));
    forgetEmbed(KEY);
    expect(await page(`/c/${KEY}`)).toEqual({ frameAncestors: [WEBSITE], crossOrigin: false });
  });

  it("asks again in seconds for a chat that has no websites yet", async () => {
    vi.useFakeTimers();
    try {
      lookup.mockResolvedValueOnce(open([]));
      await page(`/c/${KEY}`);
      vi.advanceTimersByTime(5_001);
      lookup.mockResolvedValueOnce(open([WEBSITE]));
      expect(await page(`/c/${KEY}`)).toEqual({ frameAncestors: [WEBSITE], crossOrigin: false });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe("the security headers with the websites of a chat", () => {
  it("names the websites in frame-ancestors, and 'none' without them", () => {
    expect(buildCsp({ nonce: "n" })).toContain("frame-ancestors 'none'");
    expect(buildCsp({ nonce: "n", frameAncestors: [] })).toContain("frame-ancestors 'none'");
    expect(buildCsp({ nonce: "n", frameAncestors: [WEBSITE, "https://b.example.com"] })).toContain(
      `frame-ancestors ${WEBSITE} https://b.example.com;`,
    );
  });

  it("drops X-Frame-Options only when some website may frame the page", () => {
    const base = { nonce: "n", production: true, secureOrigin: true };
    expect(buildSecurityHeaders(base)["X-Frame-Options"]).toBe("DENY");
    expect(buildSecurityHeaders({ ...base, frameAncestors: [] })["X-Frame-Options"]).toBe("DENY");
    expect(
      buildSecurityHeaders({ ...base, frameAncestors: [WEBSITE] })["X-Frame-Options"],
    ).toBeUndefined();
    expect(buildSecurityHeaders(base)["Cross-Origin-Resource-Policy"]).toBe("same-origin");
    expect(
      buildSecurityHeaders({ ...base, crossOriginResource: true })["Cross-Origin-Resource-Policy"],
    ).toBe("cross-origin");
  });
});

describe("the proxy with the chat", () => {
  const parsed = parseEnvironment(productionEnv());
  if (!parsed.ok) throw new Error("test environment is not valid");
  const config = parsed.config;
  const run = (path: string, embed?: Parameters<typeof handleProxy>[1]["embed"]) =>
    handleProxy(new NextRequest(`https://app.example.com${path}`), {
      config,
      renewer: createRenewer({ refresh: vi.fn<RefreshFunction>(), now: () => 0 }),
      now: () => 0,
      nonce: () => "NONCE",
      ...(embed === undefined ? {} : { embed }),
    });

  it("answers the page of a chat with the websites that may frame it", async () => {
    const embed = vi.fn().mockResolvedValue({ frameAncestors: [WEBSITE], crossOrigin: false });
    const response = await run(`/c/${KEY}`, embed);
    expect(response.headers.get("content-security-policy")).toContain(`frame-ancestors ${WEBSITE}`);
    expect(response.headers.get("x-frame-options")).toBeNull();
    expect(embed).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: `/c/${KEY}`, method: "GET" }),
    );
  });

  it("keeps the strict headers when there is no policy or it fails", async () => {
    for (const embed of [
      undefined,
      vi.fn().mockResolvedValue(null),
      vi.fn().mockRejectedValue(new Error("down")),
    ]) {
      const response = await run(`/c/${KEY}`, embed);
      expect(response.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
      expect(response.headers.get("x-frame-options")).toBe("DENY");
      expect(response.headers.get("cross-origin-resource-policy")).toBe("same-origin");
    }
  });
});

describe("the script for the websites", () => {
  it("is plain JavaScript that opens the page of the chat in a frame", async () => {
    const script = widgetScript();
    // Only parsed, never run
    expect(() => new Script(script)).not.toThrow();
    expect(script).toContain('"/c/" + key + "?origin="');
    expect(script).toContain("event.source !== frame.contentWindow");
    // It does not show until the chat says it is there: never a broken square in front of a visitor
    expect(script.indexOf('style.visibility = "hidden"')).toBeGreaterThan(0);
    expect(script.indexOf('style.visibility = "hidden"')).toBeLessThan(script.indexOf("place()"));
    expect(script).toContain('style.visibility = "visible"');
    // A frame that never says it is there is taken away, with the reason in the console
    expect(script).toContain("frame.parentNode.removeChild(frame)");
    expect(script).toContain("Your websites");
    const response = widgetResponse();
    expect(response.headers.get("content-type")).toContain("text/javascript");
    expect(response.headers.get("cache-control")).toBe("public, max-age=300");
    expect(await response.text()).toBe(script);
  });
});
