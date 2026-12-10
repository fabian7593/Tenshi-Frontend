import { companyOrigin, hostKind, normalizeHost } from "./host";

/**
 * Whose address is this? (specs/020-security.md, section 8.) The one function that decides it, for every request. Pure:
 * the two questions it may need come in `lookup`, so every case is tested without a server.
 */

/** The brand a company shows at its own address. */
export interface SiteBrand {
  displayName: string;
  /** Address of the logo in this web; `null`: no logo. */
  logoSrc: string | null;
  accent: string | null;
  hidePoweredBy: boolean;
}

/** The company of a domain, as the backend answers it. The id is for the server: it never goes to a public page. */
export interface SiteCompany {
  organizationId: string;
  slug: string;
  brand: SiteBrand;
}

export interface CompanySite extends SiteCompany {
  kind: "company";
  origin: string;
  host: string;
}

export type Site =
  /** The address of the SaaS: everything works as always. */
  | { kind: "main"; origin: string }
  /** The own domain of a company: only that company and its client spaces open there. */
  | CompanySite
  /** Nobody's address (not connected yet, or not any more): a neutral page that names nobody. */
  | { kind: "unknown" }
  /** The backend did not answer and nothing was saved: nobody can say whose it is, so nothing opens. */
  | { kind: "unavailable" };

export type Answer<T> = { kind: "found"; value: T } | { kind: "missing" } | { kind: "unavailable" };

export interface SiteLookup {
  /** The switch `saas.custom_domains` of the backend; `unavailable` when it did not answer and nothing was saved. */
  customDomains: () => Promise<Answer<boolean>>;
  /** The company that opens at this name. */
  company: (host: string) => Promise<Answer<SiteCompany>>;
}

/**
 * The site of a host. With the custom domains off every address is the main one and the backend is asked nothing about
 * it. The main address never waits for the backend.
 */
export async function resolveSite(
  host: string | null,
  mainOrigin: string,
  lookup: SiteLookup,
): Promise<Site> {
  const main: Site = { kind: "main", origin: mainOrigin };
  const kind = hostKind(host, normalizeHost(new URL(mainOrigin).host));
  if (kind === "main") return main;

  const enabled = await lookup.customDomains();
  if (enabled.kind === "unavailable") return { kind: "unavailable" };
  if (enabled.kind === "missing" || !enabled.value) return main;
  if (kind === "unknown" || host === null) return { kind: "unknown" };

  const company = await lookup.company(host);
  if (company.kind === "unavailable") return { kind: "unavailable" };
  if (company.kind === "missing") return { kind: "unknown" };
  return { kind: "company", origin: companyOrigin(host, mainOrigin), host, ...company.value };
}

/** The origin a request that changes something must come from; `null`: none is accepted. */
export const originOf = (site: Site): string | null =>
  site.kind === "main" || site.kind === "company" ? site.origin : null;
