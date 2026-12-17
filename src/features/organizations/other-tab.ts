import "server-only";
import { enterCompany, loadSessionContext } from "@/features/auth/server";
import { guardSameSite } from "@/features/site/server";
import {
  canGoBack,
  changeOf,
  DRAWN_FOR_HEADER,
  holderOf,
  markOf,
  readMark,
  type Change,
} from "@/lib/drawn-for";
import { createSessionData, type SessionData } from "@/lib/session/payload";
import { readSession } from "@/lib/session/server";
import { closedHere, writeSessionCookie } from "@/lib/session/write";
import { endSupportVisit } from "./dal/console";

/**
 * What a page asks when another tab of the browser may have changed who is signed in (`lib/drawn-for`). These two are
 * the only answers the door of the proxy gives to a page of another company.
 */

const status = (code: number): Response =>
  new Response(null, { status: code, headers: { "cache-control": "no-store" } });

const pageOf = (request: Request) => readMark(request.headers.get(DRAWN_FOR_HEADER));

/** `GET /api/drawn-for`: 204 when the page is still right; otherwise what changed, with the names to tell it. */
export async function handleWhoIsSignedIn(request: Request): Promise<Response> {
  const mark = pageOf(request);
  const session = await readSession();
  if (mark === markOf(session)) return status(204);
  const answer = (change: Change) =>
    Response.json(change, { headers: { "cache-control": "private, no-store" } });
  if (session === null) return answer({ kind: "signed_out", here: await closedHere() });
  const [page, now] = [holderOf(mark), holderOf(markOf(session))];
  const context = await loadSessionContext(session);
  if (!context.ok || page === null || now === null) return answer({ kind: "unknown" });
  const { user, organization } = context.value;
  return answer(changeOf(page, now, { person: user.email, company: organization?.name ?? null }));
}

/** The session after leaving a support visit, or `null` when the backend refused. */
async function leaveVisit(session: SessionData): Promise<SessionData | null> {
  const ended = await endSupportVisit(session);
  if (!ended.ok) return null;
  const next = createSessionData(ended.value, Date.now(), session.locale);
  const back = { ...next, created: session.created };
  await writeSessionCookie(back);
  return back;
}

/**
 * `POST /api/drawn-for`: puts the session back in the company of the page ("Back to Acme"). Only for the same person,
 * and never into a support visit. 204: the page may go on as it was. 409: it could not (the company closed, the person is
 * not in it any more); the session stays where it is.
 */
export async function handleGoBack(request: Request): Promise<Response> {
  const refused = await guardSameSite(request);
  if (refused !== null) return refused;
  const [page, session] = [holderOf(pageOf(request)), await readSession()];
  const now = holderOf(markOf(session));
  if (session === null || page === null || now === null || !canGoBack(page, now))
    return status(409);
  const back = now.support ? await leaveVisit(session) : session;
  if (back === null) return status(409);
  if (page.company === null) return status(204);
  return status((await enterCompany(back, page.company)).ok ? 204 : 409);
}
