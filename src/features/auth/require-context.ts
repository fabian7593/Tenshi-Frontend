import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { RETURN_TO_HEADER } from "@/lib/security/nonce";
import { requireContext as requireContextWith } from "@/lib/session/server";
import { gateAddress, gateCovers, pathOfRequest } from "./consent-gate-rules";
import { currentCompanySite } from "@/features/site/server";
import { loadGuestContext, loadSessionContext } from "./dal/site-access";

/**
 * Session and context of the request for pages and actions (redirects to sign-in when there is no session).
 *
 * It is also where the gate of the terms is decided, on the server and for EVERY request: while the backend says a
 * required consent is missing, a page of the app does not run (so its data is neither read nor sent) and the person goes
 * to `/accept-terms`. The path comes from the header the proxy writes (the browser cannot set it). Every page of the
 * shell calls it, directly or through `openPage` (a test checks it).
 */
export async function requireContext() {
  const found = await requireFrameContext();
  if (found.context.consentsMissing.length === 0) return found;
  const requested = (await headers()).get(RETURN_TO_HEADER);
  if (gateCovers(pathOfRequest(requested))) return redirect(gateAddress(requested));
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
 * The session and context of an account that may still have no company at this address: the page where it joins with an
 * invitation and its actions, nothing else. At the main address it is `requireContext`.
 */
export async function requireGuestContext() {
  if ((await currentCompanySite()) === null) return requireContext();
  return requireContextWith(loadGuestContext);
}
