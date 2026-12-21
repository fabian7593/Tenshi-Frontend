export interface OriginCheckInput {
  method: string;
  origin: string | null;
  secFetchSite: string | null;
}

export interface OriginCheckOptions {
  /**
   * The origin of the site the request came to (`originOf` of `lib/site`): `TENSHI_FRONTEND_ORIGIN`, or the one of the
   * own domain of a company. `null` (nobody's address): nothing is accepted.
   */
  expectedOrigin: string | null;
  production: boolean;
  /**
   * The one method the route takes: `POST` (the default), or `PATCH` for the parts of an upload of the tray (spec 130,
   * d5), which send bytes and keep the offset of the protocol of resumable uploads.
   */
  method?: "POST" | "PATCH";
}

export type OriginDecision =
  | { allowed: true }
  | { allowed: false; status: 403 | 405; reason: "method" | "origin" | "fetch_site" };

/**
 * Rules for route handlers that change data (specs/020-security.md section 3): only POST (or the one method the route
 * names), `Origin` equal to the origin of the site of the request, and `Sec-Fetch-Site: same-origin` (a missing header
 * is refused in production).
 */
export function checkOrigin(input: OriginCheckInput, options: OriginCheckOptions): OriginDecision {
  if (input.method.toUpperCase() !== (options.method ?? "POST"))
    return { allowed: false, status: 405, reason: "method" };
  if (options.expectedOrigin === null || input.origin !== options.expectedOrigin)
    return { allowed: false, status: 403, reason: "origin" };
  if (input.secFetchSite === null) {
    return options.production
      ? { allowed: false, status: 403, reason: "fetch_site" }
      : { allowed: true };
  }
  return input.secFetchSite === "same-origin"
    ? { allowed: true }
    : { allowed: false, status: 403, reason: "fetch_site" };
}

/** The refusal to send, or null when the request may go on. The body never says why. */
export function guardRouteHandler(request: Request, options: OriginCheckOptions): Response | null {
  const decision = checkOrigin(
    {
      method: request.method,
      origin: request.headers.get("origin"),
      secFetchSite: request.headers.get("sec-fetch-site"),
    },
    options,
  );
  if (decision.allowed) return null;
  const headers = decision.status === 405 ? { Allow: options.method ?? "POST" } : undefined;
  return new Response(null, { status: decision.status, headers });
}
