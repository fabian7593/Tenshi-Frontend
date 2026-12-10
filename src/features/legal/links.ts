import type { FrontendConfig } from "@/lib/frontend-config/schema";

/** The two legal pages every project has. A consent of the backend (`terms`, `privacy`) points to the one of its name. */
export const LEGAL_KINDS = ["terms", "privacy"] as const;
export type LegalKind = (typeof LEGAL_KINDS)[number];

export const isLegalKind = (value: string): value is LegalKind =>
  (LEGAL_KINDS as readonly string[]).includes(value);

/** Where a legal text is read: the page of this site, or the page of another site the project points to. */
export interface LegalLink {
  href: string;
  /** The page is on another site: it opens in a new tab. */
  external: boolean;
}

const KEYS = { terms: "TERMS", privacy: "PRIVACY" } as const;

/**
 * The link to each legal page, from `LEGAL` of the configuration (a page of the site, or the address given). `at` is the
 * main address when the page that shows them is at the own domain of a company: the legal pages are only at the main one.
 */
export function legalLinks(
  legal: FrontendConfig["LEGAL"],
  at: string | null = null,
): Record<LegalKind, LegalLink> {
  const of = (kind: LegalKind): LegalLink => {
    const document = legal[KEYS[kind]];
    if (document.SOURCE === "link") return { href: document.URL, external: true };
    return at === null
      ? { href: `/${kind}`, external: false }
      : { href: `${at}/${kind}`, external: true };
  };
  return { terms: of("terms"), privacy: of("privacy") };
}
