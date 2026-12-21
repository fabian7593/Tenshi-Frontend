/**
 * The headers that tell the backend the IP of the visitor (the rate limits and the audit trail count per IP).
 *
 * Two ways, both of the backend (docs/en/deployment.md, "The IP of the visitor"):
 * - with a shared key (`SERVER.TRUSTED_CLIENT_IP`): the web sends `x-client-ip` and `x-proxy-key`. The backend trusts the
 *   IP only when the key matches, so nobody who calls the backend directly can invent one;
 * - without a key: the web sends `x-forwarded-for`, which the backend reads only when it runs with `TRUST_PROXY`.
 */

/** The person behind the request being served. */
export interface Visitor {
  ip?: string;
  userAgent?: string;
}

/** What a browser may say of itself: printable characters, never a line break. */
const USER_AGENT = /^[\x20-\x7E]{1,500}$/;
const IP_CHARS = /^[0-9a-fA-F:.]{2,45}$/;

/** Headers that only this module writes: a caller of the client can never replace them. */
export const VISITOR_IP_HEADERS = ["x-forwarded-for", "x-client-ip", "x-proxy-key"] as const;

/** The headers for one call: none when the IP is missing or does not look like an IP. */
export function visitorIpHeaders(
  clientIp: string | undefined,
  proxyKey: string | undefined,
): Record<string, string> {
  if (clientIp === undefined || !IP_CHARS.test(clientIp)) return {};
  if (proxyKey !== undefined && proxyKey !== "")
    return { "x-client-ip": clientIp, "x-proxy-key": proxyKey };
  return { "x-forwarded-for": clientIp };
}

/** The IP and the browser of the person, so a session says "Chrome on Windows" and not the server of the web. */
export function visitorHeaders(
  visitor: Visitor,
  proxyKey: string | undefined,
): Record<string, string> {
  const browser = visitor.userAgent;
  return {
    ...visitorIpHeaders(visitor.ip, proxyKey),
    ...(browser !== undefined && USER_AGENT.test(browser) ? { "user-agent": browser } : {}),
  };
}
