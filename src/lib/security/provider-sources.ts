/**
 * What the Content-Security-Policy opens for the payment providers, and only on the routes of the checkout. A provider
 * that draws its own form or frame needs its own domains; the rest of the web keeps the strict policy of
 * specs/020-security.md. Pure: the proxy gives it the providers the backend offers right now, and a provider the backend
 * does not offer opens nothing.
 *
 * Sources of each domain (read 2026-12-07):
 * - Stripe: https://docs.stripe.com/security/guide#content-security-policy. `js.stripe.com` serves Stripe.js and the
 *   frames of the Payment Element, `hooks.stripe.com` the 3-D Secure challenge, `api.stripe.com` the calls of Stripe.js,
 *   `m.stripe.network` and `r.stripe.com` its fraud signals. To be confirmed in the sandbox with the owner.
 * - The test provider: the page of the backend (`/payments/fake/checkout/embedded`) in an iframe; only the origin of the
 *   backend, and only while the backend offers the test provider.
 * - PayPal, Tilopay: their hosted pages are a navigation of the whole tab, not a frame or a script of this page, so they
 *   open nothing.
 */

export interface ExtraSources {
  script: readonly string[];
  frame: readonly string[];
  connect: readonly string[];
}

/** The routes that pay: the checkout and the page the hosted checkouts come back to. */
export const CHECKOUT_PATHS: readonly string[] = ["/billing/checkout", "/billing/return"];

export const isCheckoutPath = (pathname: string): boolean =>
  CHECKOUT_PATHS.some((path) => pathname === path || pathname === `${path}/`);

const STRIPE: ExtraSources = {
  script: ["https://js.stripe.com"],
  frame: ["https://js.stripe.com", "https://hooks.stripe.com"],
  connect: ["https://api.stripe.com", "https://m.stripe.network", "https://r.stripe.com"],
};

/** The providers the checkout may draw inside the page, by what the backend offers (`GET /plans`). */
export interface OfferedProvider {
  name: string;
  flows: readonly string[];
}

/** The extra sources for a checkout route, or `null` when the strict policy is enough. */
export function sourcesFor(
  providers: readonly OfferedProvider[],
  backendOrigin: string,
): ExtraSources | null {
  const script: string[] = [];
  const frame: string[] = [];
  const connect: string[] = [];
  for (const provider of providers) {
    if (provider.name === "stripe" && provider.flows.includes("embedded")) {
      script.push(...STRIPE.script);
      frame.push(...STRIPE.frame);
      connect.push(...STRIPE.connect);
    }
    if (provider.name === "fake" && provider.flows.includes("embedded")) frame.push(backendOrigin);
  }
  return script.length + frame.length + connect.length === 0
    ? null
    : { script: [...new Set(script)], frame: [...new Set(frame)], connect: [...new Set(connect)] };
}
