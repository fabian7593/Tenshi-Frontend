import { buildCsp, type CspOptions } from "./csp";

export interface HeaderOptions {
  nonce: string;
  production: boolean;
  /** The public origin is https: HSTS and upgrade-insecure-requests apply. */
  secureOrigin: boolean;
  /**
   * Whether HSTS also covers the names under this one (default: yes). Not at the own domain of a company: what lives
   * under `app.acme.com` is theirs, and it may not have a padlock.
   */
  hstsSubDomains?: boolean;
  /** Extra sources of a payment provider (the routes of the checkout only). */
  extra?: CspOptions["extra"];
  /** The websites that may frame this page (`/c/<key>`); without them no page may be framed. */
  frameAncestors?: readonly string[] | null;
  /** Other websites may load this answer (the script of the chat, `/c/widget.js`). */
  crossOriginResource?: boolean;
}

export const PERMISSIONS_POLICY = [
  "accelerometer=()",
  "autoplay=()",
  "browsing-topics=()",
  "camera=()",
  "display-capture=()",
  "geolocation=()",
  "gyroscope=()",
  "magnetometer=()",
  "microphone=()",
  "payment=()",
  "usb=()",
].join(", ");

const HSTS_AGE = "max-age=63072000";
export const HSTS_VALUE = `${HSTS_AGE}; includeSubDomains`;

/** All the security headers of specs/020-security.md section 4 (the `poweredByHeader` is off in next.config). */
export function buildSecurityHeaders(options: HeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": buildCsp({
      nonce: options.nonce,
      development: !options.production,
      upgradeInsecure: options.production && options.secureOrigin,
      extra: options.extra ?? null,
      frameAncestors: options.frameAncestors ?? null,
    }),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": PERMISSIONS_POLICY,
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy":
      options.crossOriginResource === true ? "cross-origin" : "same-origin",
  };
  // An old browser reads only this header, and DENY would win over the websites of `frame-ancestors`
  if (options.frameAncestors?.length) delete headers["X-Frame-Options"];
  if (options.production && options.secureOrigin)
    headers["Strict-Transport-Security"] = options.hstsSubDomains === false ? HSTS_AGE : HSTS_VALUE;
  return headers;
}
