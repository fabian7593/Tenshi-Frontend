import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";
import { guardRouteHandler } from "@/lib/security/origin";
import {
  acceptedHost,
  createLookupCache,
  normalizeHost,
  originOf,
  resolveSite,
  type CompanySite,
  type LookupCache,
  type Site,
  type SiteCompany,
} from "@/lib/site";
import { askCompany, askCustomDomains, askPadlock } from "./dal/domains";

interface Memory {
  flag: LookupCache<boolean>;
  companies: LookupCache<SiteCompany>;
  padlocks: LookupCache<true>;
}

/**
 * One memory for the whole process: the proxy and the pages are built as different bundles, so it hangs from
 * `globalThis` and a domain that was just connected is forgotten for both at once.
 */
const MEMORY = Symbol.for("tenshi-web.sites");
const shared = globalThis as typeof globalThis & { [MEMORY]?: Memory };

function memory(): Memory {
  shared[MEMORY] ??= {
    flag: createLookupCache({ ask: askCustomDomains }),
    companies: createLookupCache({ ask: askCompany }),
    padlocks: createLookupCache({ ask: askPadlock }),
  };
  return shared[MEMORY];
}

const customDomains = () => memory().flag.get("custom_domains");

/** The site a request came to, from its headers. The proxy, the pages, the actions and the routes all ask here. */
export async function siteOfRequest(requestHeaders: Pick<Headers, "get">): Promise<Site> {
  const config = getConfig();
  const host = acceptedHost(requestHeaders, {
    hops: config.trustedProxyHops,
    keys: config.sessionKeys,
  });
  return resolveSite(host, config.origin, {
    customDomains,
    company: (name) =>
      memory().companies.get(name, clientIpFrom(requestHeaders, config.trustedProxyHops)),
  });
}

/** The site of this request. Read once per request. */
export const currentSite = cache(async (): Promise<Site> => siteOfRequest(await headers()));

/** The company whose own domain this request came to, or `null` at the main address. */
export async function currentCompanySite(): Promise<CompanySite | null> {
  const site = await currentSite();
  return site.kind === "company" ? site : null;
}

/**
 * A page that is only at the main address: the prices, the platform, the branded sign-in pages. The proxy answers 404 for
 * them anywhere else; their layouts call this too, so a mistake in one of the two opens nothing.
 */
export async function onlyAtMain(): Promise<void> {
  if ((await currentSite()).kind !== "main") notFound();
}

/**
 * The check of every route handler that changes something: the request must come from a page of the same site it goes to.
 * The domain of a company cannot send to the main address nor to the domain of another one. `null`: it may go on.
 */
export async function guardSameSite(
  request: Request,
  method: "POST" | "PATCH" = "POST",
): Promise<Response | null> {
  const site = await siteOfRequest(request.headers);
  return guardRouteHandler(request, {
    expectedOrigin: originOf(site),
    production: getConfig().production,
    method,
  });
}

/** Whether the padlock of this name may be issued. `null`: the backend did not answer. */
export async function padlockAllowed(domain: string): Promise<boolean | null> {
  const enabled = await customDomains();
  if (enabled.kind === "unavailable") return null;
  if (enabled.kind === "missing" || !enabled.value) return false;
  const answer = await memory().padlocks.get(domain);
  return answer.kind === "unavailable" ? null : answer.kind === "found";
}

/**
 * `GET /api/tls/allowed?domain=`: 200 when the server in front may get the padlock of this name, 404 when not, 503 when
 * nobody can say now (it is not issued then either). No key and no body: it says nothing more than opening the domain
 * would. The answers are remembered and the questions to the backend have a budget, so made-up names cost nothing.
 */
export async function handlePadlockQuestion(request: Request): Promise<Response> {
  const domain = normalizeHost(new URL(request.url).searchParams.get("domain"));
  const allowed = domain === null ? false : await padlockAllowed(domain);
  return new Response(null, {
    status: allowed === null ? 503 : allowed ? 200 : 404,
    headers: { "cache-control": "no-store" },
  });
}

export { handleUnavailable } from "./unavailable";

/** A domain that was just proved, changed or removed: the next visit asks again instead of reading an old answer. */
export function forgetDomain(domain: string): void {
  memory().companies.forget(domain);
  memory().padlocks.forget(domain);
}

/** For tests. */
export function resetSitesForTests(): void {
  shared[MEMORY] = undefined;
}
