import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { RETURN_TO_HEADER } from "@/lib/security/nonce";
import { readSession, requireContext as requireContextWith } from "@/lib/session/server";
import { needsCompany } from "@/lib/session/context";
import {
  WELCOME_PATH,
  companyGateCovers,
  gateAddress,
  gateCovers,
  pathOfRequest,
} from "./consent-gate-rules";
import { currentCompanySite } from "@/features/site/server";
import { loadGuestContext, loadSessionContext } from "./dal/site-access";

/**
 * Session and context of the request for pages and actions (redirects to sign-in when there is no session).
 *
 * It is also where the gate of the terms is decided, on the server and for EVERY request: while the backend says a
 * required consent is missing, a page of the app does not run (so its data is neither read nor sent) and the person goes
 * to `/accept-terms`. The path comes from the header the proxy writes (the browser cannot set it). Every page of the
 * shell calls it, directly or through `openPage` (a test checks it).
 *
 * The same way, an account that works in no company yet (multi mode) reaches its whole account, and the rest of the app
 * waits behind `/welcome`, where it creates one or joins one.
 */
export async function requireContext() {
  const found = await requireFrameContext();
  const missingConsent = found.context.consentsMissing.length > 0;
  const noCompany = needsCompany(found.context);
  if (!missingConsent && !noCompany) return found;
  const requested = (await headers()).get(RETURN_TO_HEADER);
  const path = pathOfRequest(requested);
  if (missingConsent && gateCovers(path)) return redirect(gateAddress(requested));
  if (noCompany && companyGateCovers(path)) return redirect(WELCOME_PATH);
  return found;
}

/**
 * The same session and context for the FRAME of the app (the shell layout and what it draws around the page: notices,
 * sheets), without the gate of the terms. A layout is not drawn again when the person moves from page to page, so a
 * redirect thrown there stays in the browser's copy of the frame and fires again on every step: signing in with a text
 * missing sent the page to `/accept-terms` in a loop. The gate lives in the pages, which run on every request. This is
 * the practice Next.js recommends: checks close to the data, not in layouts.
 */
export async function requireFrameContext() {
  return requireContextWith(loadSessionContext);
}

/**
 * The session and context for what the page asks BY ITSELF (the count of the bell, the balance of the top bar), or
 * `null`. It never takes the person anywhere: when the session changes in another tab while the question is on its way,
 * the old token is refused, and going to sign in would lose what they were typing with their session still alive. The
 * window of the other tab tells them, and their own next step asks to sign in when it is really over.
 */
export async function peekContext() {
  const session = await readSession();
  if (session === null) return null;
  const result = await loadSessionContext(session);
  return result.ok ? { session, context: result.value } : null;
}

/**
 * The session and context of an account that may still have no company at this address: the page where it joins with an
 * invitation and its actions, nothing else. At the main address it is `requireContext`.
 */
export async function requireGuestContext() {
  if ((await currentCompanySite()) === null) return requireContext();
  return requireContextWith(loadGuestContext);
}
