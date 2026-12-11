import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { productionEnv } from "../../../test/helpers";
import { resetConfigForTests } from "@/lib/config/server";
import { SITE_HEADER } from "@/lib/site";
import { resetTenshiForTests } from "@/lib/tenshi/server";

/** The site of a request against a small backend: `app.nube.com` is of Nube (7) and `portal.lira.com` of Lira (8). */

const requestHeaders = vi.hoisted((): { current: Record<string, string> } => ({ current: {} }));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers(requestHeaders.current)),
}));
vi.mock("next-intl/server", () => ({
  getLocale: () => Promise.resolve("en"),
  getTranslations: () => Promise.resolve((key: string) => key),
}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT FOUND");
  },
}));

const {
  currentCompanySite,
  forgetDomain,
  guardSameSite,
  handlePadlockQuestion,
  handleUnavailable,
  onlyAtMain,
  padlockAllowed,
  resetSitesForTests,
  siteOfRequest,
} = await import("./server");

interface Company {
  organization_id?: unknown;
  slug: string;
  display_name: string;
  logo_url: string | null;
  accent_color: string | null;
  hide_powered_by: boolean;
}
const company = (id: unknown, slug: string, over: Partial<Company> = {}): Company => ({
  organization_id: id,
  slug,
  display_name: slug.toUpperCase(),
  logo_url: null,
  accent_color: null,
  hide_powered_by: true,
  ...over,
});

let enabled: unknown;
let capabilitiesStatus: number;
let companyStatus: number;
let companies: Record<string, Company>;
const asked: string[] = [];

function answer(url: URL): { status: number; data: unknown } {
  asked.push(`${url.pathname}${url.search}`);
  switch (url.pathname) {
    case "/app/capabilities":
      return { status: capabilitiesStatus, data: { saas: { custom_domains: enabled } } };
    case "/public/branding/by-domain": {
      const found = companies[url.searchParams.get("host") ?? ""];
      if (companyStatus !== 200) return { status: companyStatus, data: null };
      return found === undefined ? { status: 404, data: null } : { status: 200, data: found };
    }
    case "/public/tls/allowed":
      return {
        status: companies[url.searchParams.get("domain") ?? ""] === undefined ? 404 : 200,
        data: null,
      };
    default:
      throw new Error(`no answer for ${url.pathname}`);
  }
}

const from = (host: string, over: Record<string, string> = {}) =>
  siteOfRequest(new Headers({ host, ...over }));

beforeEach(() => {
  for (const [name, value] of Object.entries(productionEnv())) vi.stubEnv(name, value);
  vi.stubGlobal("fetch", (input: URL | string) => {
    const { status, data } = answer(new URL(input));
    return Promise.resolve(
      Response.json({ status: { id: 1, message: "m", http_code: status }, data }, { status }),
    );
  });
  enabled = true;
  capabilitiesStatus = 200;
  companyStatus = 200;
  companies = { "app.nube.com": company("7", "nube"), "portal.lira.com": company(8, "lira") };
  asked.length = 0;
  requestHeaders.current = {};
});
afterEach(() => {
  resetSitesForTests();
  resetConfigForTests();
  resetTenshiForTests();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("the site of a request", () => {
  it("is the company of the name, with its brand and its id as text", async () => {
    companies["app.nube.com"] = company("7", "nube", {
      logo_url: "/organization/branding/logo_file/abcdefgh12.png",
      accent_color: "#1D4ED8",
    });
    expect(await from("app.nube.com")).toEqual({
      kind: "company",
      origin: "https://app.nube.com",
      host: "app.nube.com",
      organizationId: "7",
      slug: "nube",
      brand: {
        displayName: "NUBE",
        logoSrc: "/brand/logo/abcdefgh12.png",
        accent: "#1d4ed8",
        hidePoweredBy: true,
      },
    });
    expect(await from("portal.lira.com")).toMatchObject({ organizationId: "8" });
  });

  it("never asks about the main address, and asks once about each other name", async () => {
    expect(await from("app.example.com")).toEqual({
      kind: "main",
      origin: "https://app.example.com",
    });
    expect(asked).toEqual([]);
    await from("app.nube.com");
    await from("APP.nube.com:443");
    expect(asked.filter((path) => path.includes("by-domain"))).toEqual([
      "/public/branding/by-domain?host=app.nube.com",
    ]);
  });

  it("is nobody's for an unknown name, a strange answer or one without the id of the company", async () => {
    expect((await from("app.other.com")).kind).toBe("unknown");
    for (const id of [undefined, "", null, { id: 7 }]) {
      resetSitesForTests();
      companies["app.nube.com"] = company(id, "nube");
      expect((await from("app.nube.com")).kind).toBe("unknown");
    }
    resetSitesForTests();
    companyStatus = 400;
    expect((await from("app.nube.com")).kind).toBe("unknown");
  });

  it("is unavailable, never the main address, when the backend does not answer", async () => {
    capabilitiesStatus = 503;
    expect((await from("app.nube.com")).kind).toBe("unavailable");
    expect((await from("app.example.com")).kind).toBe("main");
    for (const status of [500, 401, 403, 429]) {
      resetSitesForTests();
      capabilitiesStatus = 200;
      companyStatus = status;
      expect((await from("app.nube.com")).kind).toBe("unavailable");
    }
  });

  it("opens a company that just arrived while somebody else tries made-up names", async () => {
    const by = (ip: string) => ({ "x-forwarded-for": ip });
    for (let index = 0; index < 30; index += 1)
      await from(`made-up-${String(index)}.example.com`, by("192.0.2.1"));
    expect((await from("another.example.com", by("192.0.2.1"))).kind).toBe("unavailable");
    expect((await from("app.nube.com", by("192.0.2.2"))).kind).toBe("company");
  });

  it("answers 503 with a page a person can read, and only where nobody can say whose address it is", async () => {
    capabilitiesStatus = 503;
    requestHeaders.current = { host: "app.nube.com", "x-nonce": "N" };
    const answer = await handleUnavailable();
    expect(answer.status).toBe(503);
    expect(answer.headers.get("content-type")).toContain("text/html");
    expect(answer.headers.get("retry-after")).toBe("5");
    const page = await answer.text();
    expect(page).toContain('<html lang="en">');
    expect(page).toContain("loadFailedTitle");
    expect(page).toContain('<style nonce="N">');
    requestHeaders.current = { host: "app.example.com" };
    expect((await handleUnavailable()).status).toBe(404);
  });

  it("turns the own domains off only with a good answer that says so", async () => {
    enabled = false;
    expect((await from("app.nube.com")).kind).toBe("main");
    resetSitesForTests();
    enabled = undefined;
    expect((await from("app.nube.com")).kind).toBe("main");
    resetSitesForTests();
    // A shape this web does not know is not a "no": the main site would open at the domain of a company
    enabled = "yes";
    expect((await from("app.nube.com")).kind).toBe("unavailable");
  });

  it("takes the name of a proxy only from the place the configuration trusts", async () => {
    const forged = { "x-forwarded-host": "app.nube.com, app.example.com" };
    expect((await from("app.example.com", forged)).kind).toBe("main");
    // A header that this web did not seal says nothing
    expect((await from("app.example.com", { [SITE_HEADER]: "app.nube.com" })).kind).toBe("main");
  });

  it("is read from the headers of the page too, and closes the pages that are only at the main address", async () => {
    requestHeaders.current = { host: "app.nube.com" };
    expect(await currentCompanySite()).toMatchObject({ organizationId: "7" });
    await expect(onlyAtMain()).rejects.toThrow("NOT FOUND");
    requestHeaders.current = { host: "app.example.com" };
    expect(await currentCompanySite()).toBeNull();
    await expect(onlyAtMain()).resolves.toBeUndefined();
  });
});

describe("who may send a form to a site", () => {
  const post = (host: string, origin: string | null, site = "same-origin") =>
    guardSameSite(
      new Request(`https://${host}/org/brand/logo`, {
        method: "POST",
        headers: {
          host,
          "sec-fetch-site": site,
          ...(origin === null ? {} : { origin }),
        },
      }),
    );
  const status = async (...input: Parameters<typeof post>) => (await post(...input))?.status;

  it("only the pages of that same site", async () => {
    expect(await post("app.example.com", "https://app.example.com")).toBeNull();
    expect(await post("app.nube.com", "https://app.nube.com")).toBeNull();
    expect(await post("portal.lira.com", "https://portal.lira.com")).toBeNull();
  });

  it("never the domain of a company to the main address, nor to the one of another company", async () => {
    expect(await status("app.example.com", "https://app.nube.com")).toBe(403);
    expect(await status("portal.lira.com", "https://app.nube.com")).toBe(403);
    expect(await status("app.nube.com", "https://portal.lira.com")).toBe(403);
    // Nor the main address to a company
    expect(await status("app.nube.com", "https://app.example.com")).toBe(403);
  });

  it("never without an origin, from another scheme or port, from another site, or with another method", async () => {
    expect(await status("app.nube.com", null)).toBe(403);
    expect(await status("app.nube.com", "http://app.nube.com")).toBe(403);
    expect(await status("app.nube.com", "https://app.nube.com:8443")).toBe(403);
    expect(await status("app.nube.com", "https://app.nube.com", "cross-site")).toBe(403);
    expect(await status("app.nube.com", "https://app.nube.com", "same-site")).toBe(403);
    expect(
      (
        await guardSameSite(
          new Request("https://app.nube.com/x", { headers: { host: "app.nube.com" } }),
        )
      )?.status,
    ).toBe(405);
  });

  it("nobody to an address that is not connected, or while the backend does not answer", async () => {
    expect(await status("app.other.com", "https://app.other.com")).toBe(403);
    resetSitesForTests();
    companyStatus = 500;
    expect(await status("app.nube.com", "https://app.nube.com")).toBe(403);
    expect(await status("app.example.com", "https://app.example.com")).toBeUndefined();
  });
});

describe("the padlock of a domain", () => {
  it("is allowed only for the domain of a company", async () => {
    expect(await padlockAllowed("app.nube.com")).toBe(true);
    expect(await padlockAllowed("app.other.com")).toBe(false);
  });

  it("is refused with the own domains off, without asking about the name", async () => {
    enabled = false;
    expect(await padlockAllowed("app.nube.com")).toBe(false);
    expect(asked).toEqual(["/app/capabilities"]);
  });

  it("is not decided when the backend does not answer", async () => {
    capabilitiesStatus = 500;
    expect(await padlockAllowed("app.nube.com")).toBeNull();
  });

  it("answers the server in front with a status and nothing else", async () => {
    const ask = async (query: string) => {
      const response = await handlePadlockQuestion(
        new Request(`http://web:3001/api/tls/allowed${query}`),
      );
      return [response.status, await response.text()];
    };
    expect(await ask("?domain=app.nube.com")).toEqual([200, ""]);
    expect(await ask("?domain=App.Nube.com.")).toEqual([200, ""]);
    expect(await ask("?domain=app.other.com")).toEqual([404, ""]);
    asked.length = 0;
    for (const query of [
      "",
      "?domain=",
      "?domain=a%20b.com",
      "?domain=%2F..%2Fx",
      "?host=app.nube.com",
    ])
      expect(await ask(query)).toEqual([404, ""]);
    expect(asked).toEqual([]);
    resetSitesForTests();
    capabilitiesStatus = 503;
    expect(await ask("?domain=app.nube.com")).toEqual([503, ""]);
  });

  it("does not let made-up names turn into questions to the backend", async () => {
    for (let index = 0; index < 500; index += 1) await padlockAllowed(`a${String(index)}.evil.com`);
    expect(asked.filter((path) => path.includes("/tls/allowed")).length).toBeLessThanOrEqual(40);
  });
});

describe("a domain that was just connected or removed", () => {
  it("is asked again at once", async () => {
    expect((await from("app.new.com")).kind).toBe("unknown");
    expect(await padlockAllowed("app.new.com")).toBe(false);
    companies["app.new.com"] = company("9", "new");
    expect((await from("app.new.com")).kind).toBe("unknown");
    forgetDomain("app.new.com");
    expect(await from("app.new.com")).toMatchObject({ kind: "company", organizationId: "9" });
    expect(await padlockAllowed("app.new.com")).toBe(true);
    delete companies["app.new.com"];
    forgetDomain("app.new.com");
    expect((await from("app.new.com")).kind).toBe("unknown");
  });
});
