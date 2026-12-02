const IP = /^(?:\d{1,3}\.){3}\d{1,3}$|^[0-9a-fA-F:]{2,45}$/;

/**
 * IP of the visitor from `X-Forwarded-For`, counting `hops` entries from the RIGHT (the ones that the trusted
 * reverse proxies appended). The leftmost entries are written by the client and are never used, so nobody can
 * invent an IP to dodge the rate limits. With 0 hops (or fewer entries than hops, or an invalid entry) nothing is
 * forwarded.
 */
export function clientIpFrom(headers: Pick<Headers, "get">, hops = 1): string | undefined {
  if (!Number.isInteger(hops) || hops < 1) return undefined;
  const entries = headers
    .get("x-forwarded-for")
    ?.split(",")
    .map((entry) => entry.trim());
  const entry = entries?.[entries.length - hops];
  return entry !== undefined && IP.test(entry) ? entry : undefined;
}
