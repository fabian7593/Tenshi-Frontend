import { buildCsp } from "./csp";

export interface HeaderOptions {
  nonce: string;
  production: boolean;
  /** The public origin is https: HSTS and upgrade-insecure-requests apply. */
  secureOrigin: boolean;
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

export const HSTS_VALUE = "max-age=63072000; includeSubDomains";

/** All the security headers of specs/020-security.md section 4 (the `poweredByHeader` is off in next.config). */
export function buildSecurityHeaders(options: HeaderOptions): Record<string, string> {
  const headers: Record<string, string> = {
    "Content-Security-Policy": buildCsp({
      nonce: options.nonce,
      development: !options.production,
      upgradeInsecure: options.production && options.secureOrigin,
    }),
    "X-Content-Type-Options": "nosniff",
    "X-Frame-Options": "DENY",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": PERMISSIONS_POLICY,
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
  };
  if (options.production && options.secureOrigin) headers["Strict-Transport-Security"] = HSTS_VALUE;
  return headers;
}
