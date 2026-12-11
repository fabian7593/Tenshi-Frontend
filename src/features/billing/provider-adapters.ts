import {
  FAKE_PROVIDER,
  safeRedirectUrl,
  type CheckoutOutcome,
  type Flow,
  type FlowChooser,
  type MethodNeeds,
  type MethodOption,
  type ProviderView,
} from "./payment-rules";

/**
 * The ONE place that knows a payment provider by name. Everything else (the form, the result, the actions) works with
 * the flow of a method (`redirect`, `direct`, `embedded`, `manual`). An adapter says two things about its provider:
 * where it goes in the list (the card first, then PayPal, then the rest, the transfer last) and which flow this web uses
 * with it. A provider with no adapter is paid on its hosted page when it has one, and is not offered otherwise.
 *
 * Why each choice (the reasons are in `docs/en/checkout.md`):
 * - Stripe: its Payment Element (`embedded`) keeps the card inside Stripe's own frame (PCI SAQ A) and handles 3-D Secure
 *   by itself. It needs the publishable key of `public_config`; without it, the hosted Checkout (`redirect`). A trial with
 *   the card at the start is always the hosted page (the backend saves the card there).
 * - Tilopay: its page saves the card (`redirect`); its browser SDK is not used (the page already saves the card, and the
 *   backend charges the saved one).
 * - PayPal: the backend only offers `redirect` (approval page), so the PayPal buttons of its JS SDK are not used.
 * - The test provider: its hosted page, its embedded page (an iframe of the backend) and the test cards.
 * - The manual provider: a bank transfer with a receipt; never for a trial with the card.
 */

interface Adapter {
  rank: number;
  chooser: FlowChooser;
}

const has = (provider: ProviderView, flow: Flow): boolean => provider.flows.includes(flow);

const hostedOnly: FlowChooser = (provider) => (has(provider, "redirect") ? "redirect" : null);

const ADAPTERS: Readonly<Record<string, Adapter>> = {
  stripe: {
    rank: 0,
    chooser: (provider, needs) => {
      if (
        !needs.savesCard &&
        has(provider, "embedded") &&
        typeof provider.publicConfig?.publishable_key === "string" &&
        provider.publicConfig.publishable_key !== ""
      )
        return "embedded";
      return hostedOnly(provider, needs);
    },
  },
  tilopay: { rank: 1, chooser: hostedOnly },
  paypal: { rank: 2, chooser: hostedOnly },
  [FAKE_PROVIDER]: {
    rank: 3,
    chooser: (provider, needs) =>
      has(provider, "redirect")
        ? "redirect"
        : has(provider, "direct")
          ? "direct"
          : hostedOnly(provider, needs),
  },
  manual: {
    rank: 9,
    chooser: (provider, needs) =>
      has(provider, "manual") && needs.atOnce !== true ? "manual" : null,
  },
};

const FALLBACK: Adapter = { rank: 5, chooser: hostedOnly };
const adapterOf = (name: string): Adapter => ADAPTERS[name] ?? FALLBACK;

/**
 * The methods to offer. A trial with the card at the start needs a provider that can save a card without charging it
 * (and never the transfer). The order is the order of the adapters: the card first, then PayPal, then the rest, the
 * transfer last. A flow the backend does not list is never chosen.
 */
export function methodsOf(providers: readonly ProviderView[], needs: MethodNeeds): MethodOption[] {
  return providers
    .filter((provider) => !needs.savesCard || provider.savesCardForTrial)
    .flatMap((provider): MethodOption[] => {
      const flow = adapterOf(provider.name).chooser(provider, needs);
      return flow === null
        ? []
        : [
            {
              provider: provider.name,
              flow,
              flows: provider.flows,
              renewsAutomatically: provider.renewsAutomatically,
              // The public values travel with the method: the widget of a provider asks for them when it opens, and a
              // 3-D Secure of that provider needs the same key
              publicConfig: provider.publicConfig,
            },
          ];
    })
    .sort((a, b) => adapterOf(a.provider).rank - adapterOf(b.provider).rank);
}

/** A transfer is paid outside the web: it has instructions and a receipt, never a card. */
export const isManualMethod = (method: MethodOption): boolean => method.flow === "manual";

/** The public (publishable) key of a method, when its provider has an SDK this web can open. */
export const publishableKeyOf = (method: MethodOption | undefined): string | null => {
  const key = method?.publicConfig?.publishable_key;
  return typeof key === "string" && key !== "" ? key : null;
};

/**
 * What to do with an answer that asks the person to authenticate. The SDK of a provider is opened only when there is a
 * client secret AND a publishable key (from the answer, or from the public values the provider published): that pair is
 * what a provider with an SDK has. Anything else (the test provider has a secret that means nothing to an SDK) goes by
 * the address the answer carries, which is the page of the bank or of the backend; with neither, it is not offered.
 */
export function resolveOutcome(
  outcome: CheckoutOutcome,
  methods: readonly MethodOption[],
): CheckoutOutcome {
  if (outcome.kind !== "authenticate") return outcome;
  const key =
    outcome.publishableKey ??
    publishableKeyOf(methods.find((m) => m.provider === outcome.provider));
  if (key !== null) return { ...outcome, publishableKey: key };
  const url = safeRedirectUrl(outcome.url);
  return url === null
    ? { kind: "unavailable", method: "other" }
    : { kind: "redirect", url, payment: outcome.payment };
}
