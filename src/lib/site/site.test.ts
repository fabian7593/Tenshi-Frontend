import { describe, expect, it, vi } from "vitest";
import { key } from "../../../test/helpers";
import { seal } from "../session/seal";
import {
  acceptedHost,
  answersAnywhere,
  companyOrigin,
  existsAtCompany,
  hostKind,
  normalizeHost,
  originOf,
  requestHost,
  resolveSite,
  sealSiteHost,
  SITE_HEADER,
  type Answer,
  type SiteCompany,
  type SiteLookup,
} from "./index";

const MAIN = "https://app.example.com";

const acme: SiteCompany = {
  organizationId: "7",
  slug: "acme",
  brand: { displayName: "Acme", logoSrc: null, accent: "#0f766e", hidePoweredBy: true },
};

const found = <T>(value: T): Answer<T> => ({ kind: "found", value });

/** A backend with one company at `app.acme.com`; every question is written down. */
function backend(
  over: { enabled?: Answer<boolean>; companies?: Record<string, Answer<SiteCompany>> } = {},
) {
  const companies: Record<string, Answer<SiteCompany>> = over.companies ?? {
    "app.acme.com": found(acme),
  };
  const asked: string[] = [];
  const customDomains = vi.fn(() => Promise.resolve(over.enabled ?? found(true)));
  const lookup: SiteLookup = {
    customDomains,
    company: (host) => {
      asked.push(host);
      return Promise.resolve(companies[host] ?? { kind: "missing" });
    },
  };
  return { lookup, asked, customDomains };
}

describe("normalizeHost", () => {
  it.each([
    ["app.acme.com", "app.acme.com"],
    ["App.ACME.com", "app.acme.com"],
    ["app.acme.com:443", "app.acme.com"],
    ["app.acme.com:", "app.acme.com"],
    ["app.acme.com.", "app.acme.com"],
    ["App.Acme.Com.:8443", "app.acme.com"],
    ["  app.acme.com  ", "app.acme.com"],
    ["xn--app-9na.acme.com", "xn--app-9na.acme.com"],
    ["localhost:3001", "localhost"],
    ["web", "web"],
    ["127.0.0.1:3101", "127.0.0.1"],
    ["[::1]:3101", "[::1]"],
    ["[2001:DB8::1]", "[2001:db8::1]"],
  ])("%s is %s", (raw, expected) => {
    expect(normalizeHost(raw)).toBe(expected);
  });

  it.each([
    [null],
    [undefined],
    [""],
    ["   "],
    ["."],
    ["app..acme.com"],
    ["app.acme.com.."],
    [".acme.com"],
    ["-app.acme.com"],
    ["app-.acme.com"],
    ["app_1.acme.com"],
    ["app.acme.com/evil"],
    ["app.acme.com?x=1"],
    ["user@app.acme.com"],
    ["app.acme.com evil.com"],
    ["app.acme.com,evil.com"],
    ["app.acme.com:80:90"],
    ["app.acmé.com"],
    ["app%2eacme.com"],
    ["[::1"],
    ["[zz]"],
    [`${"a".repeat(64)}.com`],
    [`${"a.".repeat(130)}com`],
    ["app.acme.com\r\nx: 1"],
  ])("%j is not a name", (raw) => {
    expect(normalizeHost(raw)).toBeNull();
  });
});

describe("requestHost", () => {
  const of = (values: Record<string, string>, hops: number) =>
    requestHost(new Headers(values), hops);

  it("is Host, whatever X-Forwarded-Host says, when no proxy is trusted", () => {
    expect(of({ host: "app.example.com", "x-forwarded-host": "app.acme.com" }, 0)).toBe(
      "app.example.com",
    );
    expect(of({ host: "app.example.com", "x-forwarded-host": "app.acme.com" }, -1)).toBe(
      "app.example.com",
    );
    expect(of({ host: "app.example.com", "x-forwarded-host": "app.acme.com" }, 1.5)).toBe(
      "app.example.com",
    );
  });

  it("takes the entry the trusted proxy wrote, never the ones a client put before it", () => {
    expect(of({ host: "web:3001", "x-forwarded-host": "app.acme.com" }, 1)).toBe("app.acme.com");
    expect(of({ host: "web:3001", "x-forwarded-host": "evil.com, app.acme.com" }, 1)).toBe(
      "app.acme.com",
    );
    expect(of({ host: "web", "x-forwarded-host": "evil.com, app.acme.com, inner" }, 2)).toBe(
      "app.acme.com",
    );
  });

  it("falls back to Host with fewer entries than proxies, an empty entry or no header", () => {
    expect(of({ host: "app.example.com", "x-forwarded-host": "app.acme.com" }, 2)).toBe(
      "app.example.com",
    );
    expect(of({ host: "app.example.com", "x-forwarded-host": "app.acme.com, " }, 1)).toBe(
      "app.example.com",
    );
    expect(of({ host: "app.example.com" }, 1)).toBe("app.example.com");
  });

  it("is nobody's when the trusted entry is not a name, or when there is no Host", () => {
    expect(of({ host: "app.example.com", "x-forwarded-host": "a b" }, 1)).toBeNull();
    expect(of({}, 1)).toBeNull();
  });
});

describe("hostKind", () => {
  it.each([
    ["app.example.com", "main"],
    ["localhost", "main"],
    ["app.localhost", "main"],
    ["127.0.0.1", "main"],
    ["203.0.113.9", "main"],
    ["[::1]", "main"],
    ["web", "main"],
    ["app.acme.com", "ask"],
    ["example.com", "ask"],
    ["evil-app.example.com", "ask"],
    ["app.example.com.evil.com", "ask"],
    ["127.1", "unknown"],
    ["app.acme.123", "unknown"],
    [null, "unknown"],
  ] as const)("%s is %s", (host, expected) => {
    expect(hostKind(host, "app.example.com")).toBe(expected);
  });
});

describe("resolveSite", () => {
  it("never asks the backend about the main address, localhost, an IP or a name of the own network", async () => {
    for (const host of ["app.example.com", "localhost", "10.0.0.4", "[::1]", "web"]) {
      const { lookup, asked, customDomains } = backend();
      expect(await resolveSite(host, MAIN, lookup)).toEqual({ kind: "main", origin: MAIN });
      expect(asked).toEqual([]);
      expect(customDomains).not.toHaveBeenCalled();
    }
  });

  it("is the main site everywhere with the custom domains off, and asks about no name", async () => {
    for (const enabled of [found(false), { kind: "missing" } as const]) {
      const { lookup, asked } = backend({ enabled });
      for (const host of ["app.acme.com", "other.test", "app.acme.123", null])
        expect(await resolveSite(host, MAIN, lookup)).toEqual({ kind: "main", origin: MAIN });
      expect(asked).toEqual([]);
    }
  });

  it("is the company of its domain, with the origin of that domain", async () => {
    const { lookup } = backend();
    expect(await resolveSite("app.acme.com", MAIN, lookup)).toEqual({
      kind: "company",
      origin: "https://app.acme.com",
      host: "app.acme.com",
      ...acme,
    });
  });

  it("is nobody's for a name that no company has, without asking about what is not a name", async () => {
    const { lookup, asked } = backend();
    expect(await resolveSite("other.acme.com", MAIN, lookup)).toEqual({ kind: "unknown" });
    expect(asked).toEqual(["other.acme.com"]);
    expect(await resolveSite(null, MAIN, lookup)).toEqual({ kind: "unknown" });
    expect(await resolveSite("127.1", MAIN, lookup)).toEqual({ kind: "unknown" });
    expect(asked).toEqual(["other.acme.com"]);
  });

  it("opens nothing when the backend does not say (never the main site by mistake)", async () => {
    const down = { kind: "unavailable" } as const;
    expect(await resolveSite("app.acme.com", MAIN, backend({ enabled: down }).lookup)).toEqual({
      kind: "unavailable",
    });
    expect(
      await resolveSite(
        "app.acme.com",
        MAIN,
        backend({ companies: { "app.acme.com": down } }).lookup,
      ),
    ).toEqual({ kind: "unavailable" });
  });

  it("compares the main address without its port", async () => {
    const { lookup, asked } = backend();
    const main = "http://app.example.com:3101";
    expect(await resolveSite("app.example.com", main, lookup)).toEqual({
      kind: "main",
      origin: main,
    });
    expect(asked).toEqual([]);
  });
});

describe("origins", () => {
  it("keeps the scheme and the port of the app", () => {
    expect(companyOrigin("app.acme.com", MAIN)).toBe("https://app.acme.com");
    expect(companyOrigin("app.acme.test", "http://localhost:3101")).toBe(
      "http://app.acme.test:3101",
    );
  });

  it("accepts changes only at an address that is somebody's", () => {
    expect(originOf({ kind: "main", origin: MAIN })).toBe(MAIN);
    expect(
      originOf({ kind: "company", origin: "https://app.acme.com", host: "app.acme.com", ...acme }),
    ).toBe("https://app.acme.com");
    expect(originOf({ kind: "unknown" })).toBeNull();
    expect(originOf({ kind: "unavailable" })).toBeNull();
  });
});

describe("the sealed host", () => {
  const keys = [key("k1")];
  const NOW = 1_800_000_000_000;

  it("survives the inner request of Next.js, where Host is the one of the server", () => {
    const sealed = sealSiteHost("app.acme.com", { keys, now: NOW });
    const headers = new Headers({ host: "localhost:3001", [SITE_HEADER]: sealed });
    expect(acceptedHost(headers, { hops: 0, keys, now: NOW + 1_000 })).toBe("app.acme.com");
  });

  it("is ignored when it was written by somebody else, for another purpose, or is old", () => {
    const real = { host: "app.example.com" };
    const rules = { hops: 1, keys, now: NOW };
    const other = sealSiteHost("app.acme.com", { keys: [key("k1")], now: NOW });
    const purpose = seal("session", "app.acme.com", { keys, now: NOW, ttlSeconds: 60 });
    const old = sealSiteHost("app.acme.com", { keys, now: NOW - 61_000 });
    const notText = seal("site", { host: "app.acme.com" }, { keys, now: NOW, ttlSeconds: 60 });
    for (const value of ["app.acme.com", other, purpose, old, notText])
      expect(acceptedHost(new Headers({ ...real, [SITE_HEADER]: value }), rules)).toBe(
        "app.example.com",
      );
  });
});

describe("what exists at the domain of a company", () => {
  it.each([
    "/pricing",
    "/pricing/",
    "/terms",
    "/privacy",
    "/platform",
    "/platform/plans/3",
    "/%70latform",
    "//platform",
    "/\\platform",
    "/Platform",
    "/o/other/sign-in",
    "/oauth/google/start",
    "/oauth/callback",
    "/%zz",
  ])("%s does not", (path) => {
    expect(existsAtCompany(path)).toBe(false);
  });

  it.each([
    "/",
    "/sign-in",
    "/forgot-password",
    "/org/brand",
    "/account/companies",
    "/billing/plans",
    "/brand/logo/a.png",
    "/api/anything",
    "/platforms",
  ])("%s does", (path) => {
    expect(existsAtCompany(path)).toBe(true);
  });

  it("answers the health check and the padlock question at any address", () => {
    expect(answersAnywhere("/api/health")).toBe(true);
    expect(answersAnywhere("/api/tls/allowed")).toBe(true);
    expect(answersAnywhere("/api/health/more")).toBe(false);
    expect(answersAnywhere("/")).toBe(false);
  });
});
