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
import type { SessionContext } from "./context";
import { cookieName, SESSION_COOKIE } from "./cookies";
import { openSession, type SessionData } from "./payload";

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
  if ("status" in result.error && result.error.status === 401) {
    // A visit of the platform that ran out of time: it signs in again, and lands on the console of the companies
    if (endedReason(result.error) === "support_visit_ended")
      return redirect("/sign-in?support=ended&returnTo=%2Fplatform%2Forganizations");
    const headerStore = await headers();
    return redirect(buildSignInPath(headerStore.get(RETURN_TO_HEADER)));
  }
  // A token that slipped into a company the platform just suspended: the person is told why they are out
  if (
    "status" in result.error &&
    result.error.status === 403 &&
    endedReason(result.error) === "organization_suspended"
  )
    return redirect("/sign-in?support=suspended");
  throw new ContextUnavailableError(result.error.kind);
}
