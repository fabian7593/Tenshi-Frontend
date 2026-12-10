import { seal, unseal, type SealKey } from "../session/seal";
import { requestHost } from "./host";

/**
 * The host the proxy accepted, for the rest of the same request.
 *
 * It is needed because Next.js, when a Server Action ends in a redirect, calls itself at `http://localhost:<port>` with the
 * headers of the request: `Host` is lost on the way, and that inner request would look like the main address. The header
 * is sealed with the keys of the session (one minute of life), so a copy written by a visitor never opens.
 */
export const SITE_HEADER = "x-tenshi-site";
const SITE_HEADER_SECONDS = 60;

export interface HostRules {
  /** `TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` */
  hops: number;
  keys: readonly SealKey[];
  now?: number;
}

export function sealSiteHost(host: string, rules: Pick<HostRules, "keys" | "now">): string {
  return seal("site", host, { keys: rules.keys, now: rules.now, ttlSeconds: SITE_HEADER_SECONDS });
}

/**
 * The host this web sealed for itself; `null`: the request came from outside. At the proxy, a value means that Next.js is
 * calling this web from a Server Action.
 */
export function sealedHost(
  headers: Pick<Headers, "get">,
  rules: Pick<HostRules, "keys" | "now">,
): string | null {
  const sealed = headers.get(SITE_HEADER);
  if (sealed === null) return null;
  const opened = unseal("site", sealed, { keys: rules.keys, now: rules.now });
  return opened.ok && typeof opened.value.data === "string" ? opened.value.data : null;
}

/** The host of a request: the one this web sealed for itself, or the one the visitor asked for. */
export const acceptedHost = (headers: Pick<Headers, "get">, rules: HostRules): string | null =>
  sealedHost(headers, rules) ?? requestHost(headers, rules.hops);
