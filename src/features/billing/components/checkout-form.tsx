"use client";

import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Button, InlineAlert, RadioGroup, Select } from "@/components/ui";
import type { AppliedCoupon, CouponProblem } from "../coupon-rules";
import type { LegalKind, LegalLink } from "@/features/legal";
import { usePageMark } from "@/lib/drawn-for/use-file-address";
import { checkoutAction } from "../actions/checkout";
import {
  attemptSnapshot,
  clearAttempt,
  forgetIfRefused,
  subscribeAttempts,
  writeAttempt,
} from "../attempt-store";
import { formStays, resultKindOf } from "../checkout-result-rules";
import type { CheckoutKind } from "../checkout-rules";
import {
  attemptAfter,
  attemptFor,
  attemptSlot,
  parseAttempt,
  type Attempt,
} from "../attempt-rules";
import { FAKE_PROVIDER, FAKE_TOKENS, type Flow, type MethodOption } from "../payment-rules";
import { resolveOutcome } from "../provider-adapters";
import type { CheckoutState } from "../state";
import type { ProofLimits } from "../proof-rules";
import { CheckoutResult } from "./checkout-result";
import { CouponField } from "./coupon-field";

/** A link to a legal text: a page of this web, or the page of the project's own site (opened in a new tab). */
function LegalAnchor({ link, children }: { link: LegalLink; children: ReactNode }) {
  return link.external ? (
    <a
      className="underline underline-offset-4"
      href={link.href}
      target="_blank"
      rel="noreferrer noopener"
    >
      {children}
    </a>
  ) : (
    <Link className="underline underline-offset-4" href={link.href}>
      {children}
    </Link>
  );
}

/** The way of the fake provider that goes through its hosted page, as the other providers do. */
const HOSTED = "redirect";
/** The way of the fake provider that draws its page inside this one (an iframe). */
const IN_PAGE = "embedded";

/** What the coupon field needs: the price it is for, the one the order already has and what was wrong with it. */
export interface CouponPlace {
  priceId: number;
  applied: AppliedCoupon | null;
  problem: CouponProblem | null;
}

/**
 * The method picker and the one button that pays; with `free` there is nothing to charge today, so only the button.
 *
 * The attempt has ONE `Idempotency-Key`, kept in the tab TOGETHER with the data it was started with (way of paying, test
 * card): while no clear answer came back (no network between the browser and the web, a timeout, a 5xx) the key stays, a
 * reload or a step back finds it, the pickers are locked, and pressing again sends exactly the same key with exactly the
 * same data (the backend answers the first result, so nothing is charged twice). Any clear answer (paid, refused, failed,
 * unknown) ends the attempt: the next one gets a new key. A second click while the first call is still running is
 * ignored. Hiding or disabling things here is comfort: the action asks again and the backend decides.
 */
export function CheckoutForm({
  kind,
  planCode,
  priceId,
  seats = null,
  methods,
  payLabel,
  legal,
  free = false,
  owned = false,
  paidOnce = false,
  coupon = null,
  reviewHours = 0,
  proofLimits,
  wallets = [],
}: {
  kind: CheckoutKind;
  planCode: string | null;
  priceId: number | null;
  /** The seats of the order, only for a price per person. */
  seats?: number | null;
  methods: readonly MethodOption[];
  /** The text of the button, with the amount the backend says is due (the page wrote it). */
  payLabel: string;
  legal: Record<LegalKind, LegalLink>;
  /** There is nothing to charge today and no card to save: no way of paying is asked. */
  free?: boolean;
  /** There is nothing to pay here: only the result of the payment just made is shown, never a second button to pay. */
  owned?: boolean;
  /** Nothing is charged again after this payment: nothing is said about who renews it, nor about a next day. */
  paidOnce?: boolean;
  /** `null`: no coupon field (`PAYMENTS.COUPONS` off, or nothing a coupon can lower). */
  coupon?: CouponPlace | null;
  /** `PAYMENTS.MANUAL_REVIEW_HOURS`: the time a receipt takes to be reviewed. */
  reviewHours?: number;
  proofLimits?: ProofLimits;
  /** The wallets Stripe's card element offers where the device has them (`apple_pay`, `google_pay`). */
  wallets?: readonly string[];
}) {
  const t = useTranslations("billing.checkout");
  const router = useRouter();
  const [pickedProvider, setPickedProvider] = useState(methods[0]?.provider ?? "");
  const [pickedCard, setPickedCard] = useState<string>(HOSTED);
  const [state, setState] = useState<CheckoutState | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);

  // The attempt without a clear answer (its key and data), kept in the tab under the slot of this checkout. A reload or a
  // step back finds it there: it is repeated as it was, with the pickers locked. `memory` is the same attempt for a
  // browser that refuses the storage.
  const slot = attemptSlot({ mark: usePageMark(), kind, planCode, priceId, seats });
  const stored = useSyncExternalStore(
    subscribeAttempts,
    () => attemptSnapshot(slot),
    () => null,
  );
  const [memory, setMemory] = useState<Attempt | null>(null);
  const found = parseAttempt(stored);
  const kept =
    found !== null &&
    (found.data.provider === null ||
      methods.some((method) => method.provider === found.data.provider))
      ? found
      : memory;
  const locked = kept !== null;
  const shownState: CheckoutState | null = state ?? (locked ? { lost: true } : null);

  // While an attempt is kept, it is shown as it was started: with its way of paying, or with none
  const asksMethod = kept === null ? !free : kept.data.provider !== null;
  const provider = kept?.data.provider ?? pickedProvider;
  const card =
    kept === null
      ? pickedCard
      : kept.data.flow === "direct" && kept.data.token !== null
        ? kept.data.token
        : kept.data.flow === "embedded"
          ? IN_PAGE
          : HOSTED;

  const shown = resultKindOf(shownState);
  const fake = asksMethod && provider === FAKE_PROVIDER;
  const chosen = methods.find((method) => method.provider === provider);
  const named = (name: string) => (t.has(`providers.${name}`) ? t(`providers.${name}`) : name);
  // Apple Pay and Google Pay are not providers: Stripe's card element shows them where the device has them
  const walletWord = [
    wallets.includes("apple_pay") ? "Apple Pay" : null,
    wallets.includes("google_pay") ? "Google Pay" : null,
  ].filter((word) => word !== null);
  const labelOf = (name: string) =>
    name === "stripe" && walletWord.length > 0
      ? t("providers.stripeWallets", { wallets: walletWord.join(" · ") })
      : named(name);

  const pay = () => {
    if (busy.current || (kept === null && asksMethod && chosen === undefined)) return;
    // The fake provider takes a test card ("redirect" = its hosted page, "embedded" = its page inside this one); every
    // other provider is paid the way its adapter says (`chosen.flow`)
    const direct = fake && card !== HOSTED && card !== IN_PAGE;
    const flow: Flow = fake
      ? direct
        ? "direct"
        : card === IN_PAGE
          ? "embedded"
          : "redirect"
      : (chosen?.flow ?? "redirect");
    const attempt = attemptFor(
      kept,
      {
        provider: asksMethod ? provider : null,
        flow: asksMethod ? flow : null,
        token: direct ? card : null,
        coupon: kind === "buy" ? (coupon?.applied?.code ?? null) : null,
      },
      () => crypto.randomUUID(),
    );
    busy.current = true;
    // Kept BEFORE the call: a reload in the middle of it must find the same key and the same data
    writeAttempt(slot, attempt);
    setMemory(attempt);
    const unwatch = forgetIfRefused(slot, attempt.key);
    startTransition(async () => {
      try {
        let result: CheckoutState;
        try {
          result = await checkoutAction({
            kind,
            planCode,
            priceId,
            seats,
            provider: attempt.data.provider,
            flow: attempt.data.flow,
            token: attempt.data.token,
            coupon: attempt.data.coupon,
            key: attempt.key,
          });
        } catch {
          // The call never got an answer (the network fell between this browser and the web): same as a lost answer
          result = { lost: true };
        }
        // No clear answer: the attempt stays as it was. Any clear answer ends it.
        if (attemptAfter(attempt, result.lost === true ? "lost" : "answered") === null) {
          clearAttempt(slot);
          setMemory(null);
        }
        // An authentication goes to the SDK of the provider or to its page, whichever the answer allows
        const outcome =
          result.outcome === undefined ? undefined : resolveOutcome(result.outcome, methods);
        setState(outcome === undefined ? result : { ...result, outcome });
        if (outcome?.kind === "redirect") window.location.assign(outcome.url);
        else if (outcome?.kind === "waiting")
          router.push(`/billing/return?payment=${encodeURIComponent(outcome.reference)}`);
      } finally {
        unwatch();
        busy.current = false;
      }
    });
  };

  const retry = shown === "failed" || shown === "error" || shown === "lost";
  if (owned && shownState === null)
    return (
      <InlineAlert tone="info">
        <div className="flex flex-col gap-2" data-testid="checkout-owned">
          <p className="m-0">{t(kind === "renew" ? "ownedRenew" : "owned")}</p>
          <Link className="underline underline-offset-4" href="/billing">
            {t("result.toSubscription")}
          </Link>
        </div>
      </InlineAlert>
    );
  return (
    <div className="flex flex-col gap-5">
      {shownState === null ? null : (
        <CheckoutResult
          state={shownState}
          kind={kind}
          paidOnce={paidOnce}
          reviewHours={reviewHours}
          proofLimits={proofLimits}
          onOther={() => {
            setState(null);
          }}
        />
      )}
      {formStays(shown) ? (
        <>
          {asksMethod ? (
            <RadioGroup
              label={t("method.label")}
              value={provider}
              onValueChange={setPickedProvider}
              options={methods.map((method) => ({
                value: method.provider,
                label: labelOf(method.provider),
                ...(paidOnce
                  ? {}
                  : { hint: t(method.renewsAutomatically ? "method.auto" : "method.manual") }),
              }))}
              disabled={pending || locked}
            />
          ) : (
            <InlineAlert tone="success">
              <p className="m-0" data-testid="checkout-free">
                {t("free")}
              </p>
            </InlineAlert>
          )}
          {fake ? (
            <div className="flex flex-col gap-2" data-testid="test-cards">
              <Select
                label={t("testCard.label")}
                value={card}
                onValueChange={setPickedCard}
                options={[
                  { value: HOSTED, label: t("testCard.hosted") },
                  ...(chosen?.flows.includes("embedded") === true
                    ? [{ value: IN_PAGE, label: t("testCard.embedded") }]
                    : []),
                  ...FAKE_TOKENS.map((token) => ({ value: token, label: t(`testCard.${token}`) })),
                ]}
                disabled={pending || locked}
              />
              <InlineAlert tone="info">{t("testCard.note")}</InlineAlert>
            </div>
          ) : null}
          {coupon !== null && kept === null ? (
            <CouponField
              // Another answer of the server about the coupon starts the field again
              key={`${coupon.applied?.code ?? ""}:${coupon.problem ?? ""}`}
              priceId={coupon.priceId}
              seats={seats}
              applied={coupon.applied}
              found={coupon.problem}
              redeems={kind === "renew"}
              disabled={pending}
            />
          ) : null}
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            loading={pending}
            disabled={asksMethod && chosen === undefined && !locked}
            onClick={pay}
            data-testid="checkout-pay"
          >
            {retry ? t("retry") : payLabel}
          </Button>
        </>
      ) : null}
      <p className="m-0 text-center text-[13px] text-muted">
        {t.rich("legal", {
          terms: (chunks) => <LegalAnchor link={legal.terms}>{chunks}</LegalAnchor>,
          privacy: (chunks) => <LegalAnchor link={legal.privacy}>{chunks}</LegalAnchor>,
        })}
      </p>
    </div>
  );
}
