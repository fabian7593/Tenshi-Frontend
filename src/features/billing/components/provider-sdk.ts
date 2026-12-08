import type { Stripe } from "@stripe/stripe-js";

/**
 * Where the SDK of a provider is loaded. It is loaded ONLY here, with a dynamic `import()`, and only by the panel that
 * needs it (the checkout, when the backend offers the provider with its public key): no other page of the web downloads
 * a provider script, and the strict Content-Security-Policy opens the domain of the provider only on the checkout routes.
 * `@stripe/stripe-js/pure` has no side effect on import: Stripe.js is requested when `loadStripe` is called, not before.
 * The panels take the loader as a prop so the tests use a double of the SDK.
 */
export type StripeLoader = (publishableKey: string) => Promise<Stripe | null>;

export const loadStripeSdk: StripeLoader = async (publishableKey) => {
  const { loadStripe } = await import("@stripe/stripe-js/pure");
  return loadStripe(publishableKey);
};
