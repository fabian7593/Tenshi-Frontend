import type { SessionContext } from "../session/context";
import { brandAtCompany } from "./identity";
import { existsAtCompany } from "./paths";
import type { CompanySite } from "./resolve";

/**
 * Who works at the own domain of a company, and what they see there (specs/110-saas-shapes-and-roles.md, section 18).
 * Pure rules; the lists come from the backend. `listed` is always `GET /me/organizations/by-domain`: the companies of the
 * person that open at this domain (the company itself and, for the people of a client space of an agency, their space).
 */

/** The refusal of this web to a session that works in a company of another site (`data.reason`, like the backend's). */
export const OTHER_SITE = "other_site";
/** Where a page sends a session that does not belong here: it enters the right company, or closes the session. */
export const SITE_ACCESS_PATH = "/site-access";

type SiteId = Pick<CompanySite, "organizationId">;
type Listed = readonly { id: string }[];

const has = (listed: Listed, id: string): boolean => listed.some((item) => item.id === id);

/**
 * Whether a session may work here: its company opens at this domain, or it is a person of the agency of this domain
 * inside one of its client spaces. No company, or a company nobody can prove, is a no.
 */
export function mayWorkAt(
  site: SiteId,
  context: Pick<SessionContext, "organization" | "agencyAccess">,
  listed: Listed,
): boolean {
  if (context.organization === null) return false;
  if (has(listed, context.organization.id)) return true;
  return context.agencyAccess?.agencyId === site.organizationId && has(listed, site.organizationId);
}

/** The client spaces a person may enter here: the ones of the agency of this domain, and only for its own team. */
export function clientsAt<T extends { agencyId: string }>(
  site: SiteId,
  clients: readonly T[],
  listed: Listed,
): T[] {
  if (!has(listed, site.organizationId)) return [];
  return clients.filter((client) => client.agencyId === site.organizationId);
}

/** The company a person lands in: the one of the domain, or the first of theirs that opens here and may be entered. */
export function companyToEnter<T extends { id: string; suspended: boolean; paused: boolean }>(
  site: SiteId,
  listed: readonly T[],
): T | null {
  const open = listed.filter((item) => !item.suspended && !item.paused);
  return open.find((item) => item.id === site.organizationId) ?? open[0] ?? null;
}

/**
 * The context of a person at the domain of a company: nobody creates companies there nor hears about invitations of
 * other ones, the providers (Google...) are not offered, and the brand is never the one of the SaaS.
 */
export function contextAt(
  site: Pick<CompanySite, "brand">,
  context: SessionContext,
): SessionContext {
  return {
    ...context,
    branding: brandAtCompany(context.branding ?? site.brand),
    canCreateOrganization: false,
    createOrganizationDenied: "creation_not_allowed",
    pendingInvitations: 0,
    planIntent: null,
    modules: new Set([...context.modules].filter((name) => name !== "oauth")),
  };
}

/** A landing page that exists at the domain of a company (`/platform` does not). */
export const landingAt = (path: string): string =>
  existsAtCompany(path.split(/[?#]/)[0] ?? "/") ? path : "/app";
