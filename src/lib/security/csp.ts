export interface CspOptions {
  nonce: string;
  /** Development needs eval and inline styles for hot reload; production never does. */
  development?: boolean;
  /** Adds `upgrade-insecure-requests` (only when the origin is https). */
  upgradeInsecure?: boolean;
  /** Extra sources of a payment provider, only on the routes of the checkout (see `provider-sources.ts`). */
  extra?: {
    script: readonly string[];
    frame: readonly string[];
    connect: readonly string[];
  } | null;
  /**
   * The websites that may show this page in a frame (the chat for the customers of a company, `/c/<key>`). Missing or
   * null: nobody (`'none'`), as on every other page.
   */
  frameAncestors?: readonly string[] | null;
}

/**
 * Content-Security-Policy of specs/020-security.md section 4, with a per-request nonce and `strict-dynamic`.
 * Pure: the same input always gives the same text.
 */
export function buildCsp(options: CspOptions): string {
  const nonce = `'nonce-${options.nonce}'`;
  const development = options.development === true;
  const extra = options.extra ?? null;
  const more = (list: readonly string[] | undefined): string =>
    list === undefined || list.length === 0 ? "" : ` ${list.join(" ")}`;
  const directives: string[] = [
    "default-src 'self'",
    `script-src 'self' ${nonce} 'strict-dynamic'${development ? " 'unsafe-eval'" : ""}${more(extra?.script)}`,
    // Style ELEMENTS need the nonce: there is no 'unsafe-inline' for them in production (the only ones are the theme and the
    // brand color of the company, which carry the nonce, and the two that the UI library adds while the page runs; what
    // arrives after the page was loaded uses the nonce of the document, from `page-nonce.ts`).The one exception is the style ATTRIBUTE (`style-src-attr`): an attribute cannot run
    // script or load anything, and two things need it: the elements of the UI library (the region of the toasts, the hidden
    // native select of a form, the focus guards) and a width or a color that is only known at run time (a bar, a chart).
    // See docs/en/security.md, "Styles and the CSP".
    `style-src 'self' ${development ? "'unsafe-inline'" : nonce}`,
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self'",
    `connect-src 'self'${development ? " ws://localhost:* ws://127.0.0.1:*" : ""}${more(extra?.connect)}`,
    ...(extra !== null && extra.frame.length > 0 ? [`frame-src 'self'${more(extra.frame)}`] : []),
    "manifest-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    `frame-ancestors ${options.frameAncestors?.length ? options.frameAncestors.join(" ") : "'none'"}`,
    "form-action 'self'",
  ];
  if (options.upgradeInsecure === true) directives.push("upgrade-insecure-requests");
  return directives.join("; ");
}
