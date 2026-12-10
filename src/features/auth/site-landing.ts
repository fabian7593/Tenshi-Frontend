import "server-only";
import { redirect } from "next/navigation";
import { currentCompanySite, forgetDomain } from "@/features/site/server";
import { createSessionData, type SessionData } from "@/lib/session/payload";
import { readSession } from "@/lib/session/server";
import { readInvitationToken, writeSessionCookie } from "@/lib/session/write";
import { companyToEnter, mayWorkAt, type CompanySite } from "@/lib/site";
import { fetchSessionContext } from "./dal/context";
import { waitsForInvitationOf } from "./dal/invitations";
import { enterOrganization, listSiteOrganizations } from "./dal/organizations";
import type { ApiError } from "./dal/sign-in";
import { isMissing } from "./dal/site-access";
import { endSession } from "./end-session";

/** Where a person who signed in at the own domain of a company stands. */
export type Landing =
  /** Working in a company of this site (the session is a new one when it had to enter it). */
  | { kind: "in"; session: SessionData }
  /** No company here yet, and an invitation waits: the page that joins it. */
  | { kind: "invited" }
  /** Their only companies here cannot be entered now. */
  | { kind: "closed"; notice: "suspended" | "paused" }
  /** Nothing here is theirs. */
  | { kind: "none" }
  /** No company opens at this address any more. */
  | { kind: "not_ready" }
  /** The session was already closed: by the backend, or by another tab that came here a moment before. */
  | { kind: "ended" }
  /** The backend did not answer: nobody can say, so nothing opens. */
  | { kind: "unavailable" };

/** The page of the sign-in says it in words: `?access=`. */
export const NO_ACCESS_PATH = "/sign-in?access=none";
export const RETRY_PATH = "/sign-in?access=retry";
const NOT_READY_PATH = "/site-status/not-ready";

/** Where a person stands when the backend did not give their companies. */
function refusedBy(error: ApiError): Landing {
  if (isMissing(error)) return { kind: "not_ready" };
  return { kind: error.kind === "http" && error.status === 401 ? "ended" : "unavailable" };
}

/**
 * Puts a person in the company of the domain (or in their client space of its agency). It answers where they stand and, when
 * it entered a company, the new session; it writes no cookie.
 */
export async function landAtSite(session: SessionData, site: CompanySite): Promise<Landing> {
  const listed = await listSiteOrganizations(session, site.host);
  if (!listed.ok) return refusedBy(listed.error);
  const context = await fetchSessionContext(session);
  if (context.ok && mayWorkAt(site, context.value, listed.value)) return { kind: "in", session };

  const company = companyToEnter(site, listed.value);
  if (company !== null) {
    const entered = await enterOrganization(session, company.id);
    if (!entered.ok) return { kind: "unavailable" };
    const next = createSessionData(entered.value, Date.now(), session.locale);
    return { kind: "in", session: { ...next, created: session.created } };
  }
  if (listed.value.length > 0)
    return {
      kind: "closed",
      notice: listed.value.some((item) => item.suspended) ? "suspended" : "paused",
    };
  const invited =
    (await readInvitationToken()) !== null ||
    (await waitsForInvitationOf(session, site.organizationId));
  return { kind: invited ? "invited" : "none" };
}

/** The address each case goes to. `in` and `invited` keep the session; the others do not open anything. */
export function pathOfLanding(landing: Exclude<Landing, { kind: "in" }>): string {
  if (landing.kind === "invited") return "/welcome";
  if (landing.kind === "closed") return `/sign-in?support=${landing.notice}`;
  if (landing.kind === "not_ready") return NOT_READY_PATH;
  if (landing.kind === "ended") return "/sign-in";
  return landing.kind === "none" ? NO_ACCESS_PATH : RETRY_PATH;
}

/**
 * `GET /site-access`: where the server sends a session that works in a company of another site (specs/110, section 18). It
 * enters the right company when the person has one here; otherwise it closes the session, and the sign-in page says why.
 * It only moves a session to a company of this site, or closes one that opens nothing here, so a link to it does no harm.
 * A session that was already closed keeps its cookie: another tab may have just written a good one over it.
 */
export async function handleSiteAccess(): Promise<never> {
  const [site, session] = await Promise.all([currentCompanySite(), readSession()]);
  if (session === null) return redirect("/sign-in");
  if (site === null) return redirect("/");
  const landing = await landAtSite(session, site);
  if (landing.kind === "in") {
    if (landing.session !== session) await writeSessionCookie(landing.session);
    return redirect("/app");
  }
  if (landing.kind === "not_ready") forgetDomain(site.host);
  if (landing.kind === "none" || landing.kind === "closed") await endSession(session);
  return redirect(pathOfLanding(landing));
}
