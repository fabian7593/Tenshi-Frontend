import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { fakeJwt, productionEnv } from "../../../test/helpers";
import { parseEnvironment } from "../config/schema";
import { ADDRESS_LANGUAGE_HEADER } from "../i18n/address";
import { createSessionData, sealSession } from "../session/payload";
import { createRenewer, type RefreshFunction } from "../session/renew";
import type { Site } from "../site";
import { handleProxy } from "./handler";

const clock = 1_700_000_000_000;
const parsed = parseEnvironment(productionEnv());
if (!parsed.ok) throw new Error("test environment is not valid");
const { config } = parsed;

/** One request with the landing on (specs/150-landing.md, section 4.1: an address per language). */
function ask(path: string, init: { landing?: boolean; site?: Site; headers?: HeadersInit } = {}) {
  const { site } = init;
  return handleProxy(
    new NextRequest(`https://app.example.com${path}`, { headers: init.headers ?? {} }),
    {
      config,
      renewer: createRenewer({ refresh: vi.fn<RefreshFunction>(), now: () => clock }),
      now: () => clock,
      nonce: () => "NONCE",
      landing: init.landing ?? true,
      ...(site === undefined ? {} : { site: () => Promise.resolve(site) }),
    },
  );
}
const company: Site = {
  kind: "company",
  origin: "https://app.nube.com",
  host: "app.nube.com",
  organizationId: "7",
  slug: "nube",
  brand: { displayName: "Nube", logoSrc: null, accent: "#1d4ed8", hidePoweredBy: true },
};
const rewriteOf = (response: Response) => response.headers.get("x-middleware-rewrite");
const addressOf = (response: Response) =>
  response.headers.get(`x-middleware-request-${ADDRESS_LANGUAGE_HEADER}`);

describe("the landing in a language", () => {
  it("draws the same page at /es and says which language it is for", async () => {
    const response = await ask("/es");
    expect(rewriteOf(response)).toBe("https://app.example.com/");
    expect(addressOf(response)).toBe("es");
    expect(response.headers.get("content-security-policy")).toContain("'nonce-NONCE'");
  });

  it("is an address like any other when there is no landing", async () => {
    const response = await ask("/es", { landing: false });
    expect(rewriteOf(response)).toBeNull();
    expect(addressOf(response)).toBeNull();
  });

  it("does not exist at the own domain of a company", async () => {
    const response = await ask("/es", { site: company });
    expect(rewriteOf(response)).toBeNull();
    expect(addressOf(response)).toBeNull();
  });

  it("does not believe the header of the browser", async () => {
    expect(addressOf(await ask("/", { headers: { [ADDRESS_LANGUAGE_HEADER]: "ja" } }))).toBeNull();
  });

  it("wins over the language of the browser, never over the one a person chose in their account", async () => {
    const localeOf = (response: Response) =>
      response.headers.getSetCookie().find((line) => line.includes("locale="));
    expect(localeOf(await ask("/ja", { headers: { "accept-language": "es" } }))).toContain("ja");
    const session = sealSession(
      createSessionData(
        {
          accessToken: fakeJwt({ exp: Math.floor(clock / 1000) + 900, sid: "s" }),
          refreshToken: "r0",
        },
        clock,
        "es",
      ),
      config.sessionKeys,
      clock,
    );
    const chosen = await ask("/ja", { headers: { cookie: `__Host-tenshi_session=${session}` } });
    expect(localeOf(chosen) ?? "es").toContain("es");
  });
});
