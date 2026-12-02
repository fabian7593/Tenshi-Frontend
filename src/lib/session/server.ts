import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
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
    const headerStore = await headers();
    return redirect(buildSignInPath(headerStore.get(RETURN_TO_HEADER)));
  }
  throw new ContextUnavailableError(result.error.kind);
}
