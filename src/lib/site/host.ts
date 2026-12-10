/**
 * The name of the address a request came to (specs/020-security.md, section 8). Pure module.
 *
 * Nothing here is asked to anybody: it only reads the request the same way everywhere (the proxy, the pages, the actions
 * and the routes), so the four always agree on the site.
 */

type HeaderReader = Pick<Headers, "get">;

const LABEL = "[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?";
const DNS_NAME = new RegExp(`^(?:${LABEL}\\.)*${LABEL}$`);
const IPV4 = /^(?:\d{1,3}\.){3}\d{1,3}$/;
const IPV6 = /^\[[0-9a-f:.]{2,45}\]$/;
const MAX_NAME = 253;

/**
 * A host as one comparable name: lower case, without the port and without the final dot (`App.Acme.com.:443` is
 * `app.acme.com`). `null` when it is not a name nor an IP: an address with other characters never reaches the backend.
 */
export function normalizeHost(raw: string | null | undefined): string | null {
  const text = raw?.trim().toLowerCase() ?? "";
  const bare = text.replace(/:\d{0,5}$/, "");
  if (IPV6.test(bare)) return bare;
  const name = bare.endsWith(".") ? bare.slice(0, -1) : bare;
  return name.length <= MAX_NAME && DNS_NAME.test(name) ? name : null;
}

/**
 * The host the visitor asked for. It is `Host`, and `X-Forwarded-Host` only when a trusted proxy wrote it: the same rule
 * as the IP of the visitor (`TENSHI_FRONTEND_TRUSTED_PROXY_HOPS` entries from the right; the ones at the left are written
 * by the client and are never used). With fewer entries than proxies nobody trusted wrote it, and `Host` stays.
 */
export function requestHost(headers: HeaderReader, hops: number): string | null {
  if (Number.isInteger(hops) && hops >= 1) {
    const entries = headers.get("x-forwarded-host")?.split(",") ?? [];
    const entry = entries[entries.length - hops];
    if (entry !== undefined && entry.trim() !== "") return normalizeHost(entry);
  }
  return normalizeHost(headers.get("host"));
}

/**
 * What a name can be, before asking anybody:
 * - `main`: the address of the app (`TENSHI_FRONTEND_ORIGIN`), `localhost`, an IP, or a name without a dot (one of your own
 *   network, such as the one of a container). None of them can be the domain of a company;
 * - `ask`: a name that may belong to a company: only the backend knows;
 * - `unknown`: not a name at all, or one that ends in a number (no public domain does).
 */
export function hostKind(host: string | null, mainHost: string | null): "main" | "ask" | "unknown" {
  if (host === null) return "unknown";
  if (host === mainHost || IPV4.test(host) || IPV6.test(host)) return "main";
  if (!host.includes(".") || host.endsWith(".localhost")) return "main";
  return /[a-z]/.test(host.slice(host.lastIndexOf(".") + 1)) ? "ask" : "unknown";
}

/** The origin of a company: its domain with the scheme and the port of the app (`https://app.acme.com`). */
export function companyOrigin(host: string, mainOrigin: string): string {
  const url = new URL(mainOrigin);
  return `${url.protocol}//${host}${url.port === "" ? "" : `:${url.port}`}`;
}
