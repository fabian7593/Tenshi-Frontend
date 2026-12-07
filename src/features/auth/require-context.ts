import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { RETURN_TO_HEADER } from "@/lib/security/nonce";
import { requireContext as requireContextWith } from "@/lib/session/server";
import { gateAddress, gateCovers, pathOfRequest } from "./consent-gate-rules";
import { loadSessionContext } from "./dal/context";

/**
 * Session and context of the request for pages and actions (redirects to sign-in when there is no session).
 *
 * It is also where the gate of the terms is decided, on the server and for EVERY request: while the backend says a
 * required consent is missing, a page of the app does not run (so its data is neither read nor sent) and the person goes
 * to `/accept-terms`. The path comes from the header the proxy writes (the browser cannot set it).
 */
export async function requireContext() {
  const found = await requireContextWith(loadSessionContext);
  if (found.context.consentsMissing.length === 0) return found;
  const requested = (await headers()).get(RETURN_TO_HEADER);
  if (gateCovers(pathOfRequest(requested))) return redirect(gateAddress(requested));
  return found;
}
