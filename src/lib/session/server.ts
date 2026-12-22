import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { reasonOfError } from "../api-error";
import type { ApiError } from "../tenshi";
import { getConfig } from "../config/server";
import type { Result } from "../result";
import { buildSignInPath } from "../security/return-to";
import { RETURN_TO_HEADER } from "../security/nonce";
import { OTHER_SITE, SITE_ACCESS_PATH } from "../site/access";
import type { SessionContext } from "./context";
import { cookieName, SESSION_COOKIE } from "./cookies";
import { endNoticeOf, isSessionEndNotice, openSession, type SessionData } from "./payload";

/** The session of this request, or null. Read once per request. */
export const readSession = cache(async (): Promise<SessionData | null> => {
  const config = getConfig();
  const cookieStore = await cookies();
  const sealed = cookieStore.get(cookieName(SESSION_COOKIE, config.secureOrigin))?.value;
  if (sealed === undefined) return null;
  const opened = openSession(sealed, config.sessionKeys, Date.now());
  return opened.ok ? opened.value.data : null;
});

/** The session, or a redirect to /sign-in with the current path as a safe `returnTo`. */
export async function requireSession(): Promise<SessionData> {
  const session = await readSession();
  if (session !== null) return session;
  const headerStore = await headers();
  return redirect(buildSignInPath(headerStore.get(RETURN_TO_HEADER)));
}

/** The stable code of the refusal (`data.reason`), when the failure of the context call carries one. */
function endedReason(error: { kind: string }): string | null {
  return error.kind === "http" ? reasonOfError(error as ApiError) : null;
}

export type ContextLoader = (
  session: SessionData,
) => Promise<Result<SessionContext, { kind: string }>>;

const loadOnce = cache((loader: ContextLoader, session: SessionData) => loader(session));

export class ContextUnavailableError extends Error {
  constructor(readonly kind: string) {
    super(`The session context could not be loaded (${kind})`);
    this.name = "ContextUnavailableError";
  }
}

/** Session and context. A refused token goes back to sign-in; any other failure is an error for the error page. */
export async function requireContext(
  loader: ContextLoader,
): Promise<{ session: SessionData; context: SessionContext }> {
  const session = await requireSession();
  const result = await loadOnce(loader, session);
  if (result.ok) return { session, context: result.value };
  const ended = endedReason(result.error);
  const notice = ended === null ? null : endNoticeOf(ended);
  if ("status" in result.error && result.error.status === 401) {
    // The company was suspended or closed under the person: they are told why
    if (notice !== null) return redirect(`/sign-in?support=${notice}`);
    // A visit of the platform that ran out of time: it signs in again, and lands on the console of the companies
    if (endedReason(result.error) === "support_visit_ended")
      return redirect("/sign-in?support=ended&returnTo=%2Fplatform%2Forganizations");
    const headerStore = await headers();
    const signIn = buildSignInPath(headerStore.get(RETURN_TO_HEADER));
    // Closed from another device, by an administrator, by a new password: the sign-in page says which
    if (isSessionEndNotice(ended))
      return redirect(`${signIn}${signIn.includes("?") ? "&" : "?"}ended=${ended}`);
    return redirect(signIn);
  }
  // At the own domain of a company, a session that works in a company of another site: one route of the server puts it in
  // the right company or closes it (a page that is being drawn cannot write the cookie)
  if (ended === OTHER_SITE) return redirect(SITE_ACCESS_PATH);
  // A token that slipped into a company the platform just suspended (403), or into a client space its agency just
  // paused (409 workspace_paused): the person is told why they are out, never shown a raw error
  if (
    "status" in result.error &&
    (result.error.status === 403 || result.error.status === 409) &&
    notice !== null
  )
    return redirect(`/sign-in?support=${notice}`);
  throw new ContextUnavailableError(result.error.kind);
}
