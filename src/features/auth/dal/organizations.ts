import "server-only";
import { cache } from "react";
import { z } from "zod";
import { currentCompanySite } from "@/features/site/server";
import { languageHeader } from "@/lib/i18n/backend-language";
import { envelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData, Tokens } from "@/lib/session/payload";

const organizationsSchema = envelope(
  z.array(
    z.object({
      organization_id: z.union([z.string(), z.number()]),
      name: z.string(),
      role_code: z.string().nullish(),
      /** Backend 2.1m.4: the name of the role as that company sees it (shown instead of the code). */
      role_name: z.string().nullish(),
      current: z.boolean().nullish(),
      /** Backend 2.1 (platform console): `suspended` when the platform stopped the company (switching into it answers 403). */
      status: z.enum(["active", "suspended"]).nullish(),
      /** Only the owner of the company is told why. */
      suspended_reason: z.string().nullish(),
      /** Backend 2.1p: what the company is to this person; an unknown value reads as standard (no mark). */
      kind: z.enum(["standard", "agency", "client"]).nullish().catch(null),
      /** The agency of a client space (only with kind `client`). */
      agency: z.object({ id: z.string(), name: z.string() }).nullish().catch(null),
      /** A client space its agency paused: switching into it answers `409 workspace_paused`. */
      paused: z.boolean().nullish(),
      /** The company suspended this person: only with `?on_hold=true` (a backend that does not know it never sends one). */
      on_hold: z.boolean().nullish(),
    }),
  ),
);
const tokensSchema = envelope(
  z.object({ access_token: z.string().min(1), refresh_token: z.string().min(1) }),
);

export interface OrganizationChoice {
  id: string;
  name: string;
  /** Code of the role of the person in that company. */
  role: string;
  /** The name of that role, in the language of the page; `null` when the role no longer exists. */
  roleName: string | null;
  current: boolean;
  /** The platform suspended the company: it is listed, but nobody enters it. */
  suspended: boolean;
  /** Why, when the person is the owner (the backend tells nobody else); `null` otherwise. */
  suspendedReason: string | null;
  /** What the company is to this person: an agency, a client space of an agency, or a standard company. */
  kind: "standard" | "agency" | "client";
  /** The name of the agency of a client space; `null` when the backend does not send one (never guessed). */
  agencyName: string | null;
  /** A client space its agency paused: it is listed, but nobody enters it. */
  paused: boolean;
  /** That company suspended the person: listed only where the page asks for it, to say why they cannot enter. */
  onHold: boolean;
}

/**
 * Where the user belongs (multi-tenant mode): `GET /me/organizations`. At the own domain of a company, only the ones that
 * open there (`GET /me/organizations/by-domain`): the filter is of the backend, and the browser never gets the others.
 * [withOnHold] adds the companies that suspended the person.
 */
export async function listOrganizations(
  session: SessionData,
  { withOnHold = false }: { withOnHold?: boolean } = {},
): Promise<Result<OrganizationChoice[], ApiError>> {
  const site = await currentCompanySite();
  return site === null
    ? readOrganizations(session, "/me/organizations", withOnHold ? { on_hold: "true" } : undefined)
    : siteOrganizationsOnce(session, site.host);
}

/**
 * `GET /me/organizations/by-domain?host=`: the companies of the person that open at a domain. The name is the one the
 * resolver of the site accepted, never a header. `404`: no company opens there now (or the backend is too old to say).
 */
export const listSiteOrganizations = (
  session: SessionData,
  host: string,
): Promise<Result<OrganizationChoice[], ApiError>> =>
  readOrganizations(session, "/me/organizations/by-domain", { host });

/** The same list, read once while a page is drawn (the check of the session and the switcher use it). */
export const siteOrganizationsOnce = cache(listSiteOrganizations);

async function readOrganizations(
  session: SessionData,
  path: string,
  query?: Record<string, string>,
): Promise<Result<OrganizationChoice[], ApiError>> {
  const result = await tenshi().request({
    path,
    query,
    accessToken: session.at,
    headers: await languageHeader(),
    schema: organizationsSchema,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data.map((item) => ({
      id: String(item.organization_id),
      name: item.name,
      role: item.role_code ?? "",
      roleName: item.role_name?.trim() ? item.role_name.trim() : null,
      current: item.current === true,
      suspended: item.status === "suspended",
      suspendedReason: item.suspended_reason ?? null,
      kind: item.kind ?? "standard",
      agencyName: item.kind === "client" ? item.agency?.name.trim() || null : null,
      paused: item.paused === true,
      onHold: item.on_hold === true,
    })),
  };
}

/** `POST /me/organization`: enters an organization; the answer has new tokens (the old ones are closed). */
export async function enterOrganization(
  session: SessionData,
  organizationId: string,
): Promise<Result<Tokens, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/me/organization",
    body: { organization_id: organizationId },
    accessToken: session.at,
    schema: tokensSchema,
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      accessToken: result.value.data.access_token,
      refreshToken: result.value.data.refresh_token,
    },
  };
}
