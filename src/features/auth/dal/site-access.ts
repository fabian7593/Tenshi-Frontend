import "server-only";
import { z } from "zod";
import { currentSite } from "@/features/site/server";
import { contextAt, mayWorkAt, OTHER_SITE, type CompanySite } from "@/lib/site";
import type { SessionContext } from "@/lib/session/context";
import type { SessionData } from "@/lib/session/payload";
import { listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { fetchSessionContext } from "./context";
import { listSiteOrganizations, siteOrganizationsOnce } from "./organizations";

/** The refusal of this web: the company of the session (or the one asked for) does not open at this address. */
const otherSite = (): { ok: false; error: ApiError } => ({
  ok: false,
  error: {
    kind: "http",
    status: 403,
    requestId: "web",
    message: null,
    retryAfter: null,
    body: { data: { reason: OTHER_SITE } },
  },
});

export const isMissing = (error: ApiError): boolean =>
  error.kind === "http" && error.status === 404;

/**
 * Who the user is and what they can do here: `GET /me/context`, judged by the site of the request. At the main address it
 * is the answer of the backend. At the own domain of a company a session of any other company is refused with
 * `other_site`, whatever page, route or action asked for it; a failure of the check is a refusal too.
 */
export async function loadSessionContext(
  session: SessionData,
): Promise<Result<SessionContext, ApiError>> {
  const site = await currentSite();
  if (site.kind === "unknown" || site.kind === "unavailable") return otherSite();
  const result = await fetchSessionContext(session);
  if (!result.ok || site.kind === "main") return result;
  const listed = await siteOrganizationsOnce(session, site.host);
  // 404: no company opens here any more. The route of `SITE_ACCESS_PATH` shows the page of an address that is not ready
  if (!listed.ok) return isMissing(listed.error) ? otherSite() : listed;
  return mayWorkAt(site, result.value, listed.value)
    ? { ok: true, value: contextAt(site, result.value) }
    : otherSite();
}

/**
 * The context of an account that may still have no company here: only for the page where it joins with an invitation, and
 * for its actions. It never opens anything of a company.
 */
export async function loadGuestContext(
  session: SessionData,
): Promise<Result<SessionContext, ApiError>> {
  const site = await currentSite();
  if (site.kind === "unknown" || site.kind === "unavailable") return otherSite();
  const result = await fetchSessionContext(session);
  return result.ok && site.kind === "company"
    ? { ok: true, value: contextAt(site, result.value) }
    : result;
}

const clientsPage = listEnvelope(z.object({ id: z.string(), agency_id: z.string() }));
const PAGE_SIZE = 100;
const MAX_PAGES = 50;

/** Whether the person may enter this client space as a person of the agency of the domain (`GET /me/client_workspaces`). */
async function isClientOfSite(
  site: CompanySite,
  session: SessionData,
  id: string,
): Promise<Result<boolean, ApiError>> {
  for (let page = 1; page <= MAX_PAGES; page += 1) {
    const result = await tenshi().request({
      path: "/me/client_workspaces",
      query: { page, size: PAGE_SIZE },
      accessToken: session.at,
      schema: clientsPage,
    });
    if (!result.ok) return result;
    if (result.value.data.some((row) => row.id === id && row.agency_id === site.organizationId))
      return { ok: true, value: true };
    if (page >= (result.value.pagination?.total_pages ?? 1)) break;
  }
  return { ok: true, value: false };
}

/**
 * Whether the session may enter this company at this address, asked to the backend before changing anything. At the main
 * address the backend alone decides.
 */
export async function checkEntry(
  session: SessionData,
  organizationId: string,
): Promise<Result<true, ApiError>> {
  const site = await currentSite();
  if (site.kind === "main") return { ok: true, value: true };
  if (site.kind !== "company") return otherSite();
  const listed = await listSiteOrganizations(session, site.host);
  if (!listed.ok) return listed;
  const ids = listed.value.map((item) => item.id);
  if (ids.includes(organizationId)) return { ok: true, value: true };
  // The client spaces of the agency of this domain, and only for its own team
  if (!ids.includes(site.organizationId)) return otherSite();
  const client = await isClientOfSite(site, session, organizationId);
  if (!client.ok) return client;
  return client.value ? { ok: true, value: true } : otherSite();
}
