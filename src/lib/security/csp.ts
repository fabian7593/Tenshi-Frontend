export interface CspOptions {
  nonce: string;
  /** Development needs eval and inline styles for hot reload; production never does. */
  development?: boolean;
  /** Adds `upgrade-insecure-requests` (only when the origin is https). */
  upgradeInsecure?: boolean;
}

/**
 * Content-Security-Policy of specs/020-security.md section 4, with a per-request nonce and `strict-dynamic`.
 * Pure: the same input always gives the same text.
 */
export function buildCsp(options: CspOptions): string {
  const nonce = `'nonce-${options.nonce}'`;
  const development = options.development === true;
  const directives: string[] = [
    "default-src 'self'",
    `script-src 'self' ${nonce} 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}`,
    // Inline style attributes (positioning by the UI library) cannot run script; style elements need the nonce
    `style-src 'self' ${development ? "'unsafe-inline'" : nonce}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws://localhost:* ws://127.0.0.1:*" : ""}`,
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
    "form-action 'self'",
  ];
  if (options.upgradeInsecure === true) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
