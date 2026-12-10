"use client";

import { useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, useTransition, type ReactNode } from "react";
import { Button, InlineAlert, RadioGroup, Select } from "@/components/ui";
import type { CouponQuote } from "../coupon-rules";
import { takesCoupon } from "../coupon-rules";
import type { LegalKind, LegalLink } from "@/features/legal";
import { checkoutAction } from "../actions/checkout";
import { attemptSnapshot, clearAttempt, subscribeAttempts, writeAttempt } from "../attempt-store";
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
import { formatMoney } from "../money";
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

/**
 * The method picker and the one button that pays. The attempt has ONE `Idempotency-Key`, kept in the tab TOGETHER with
 * the data it was started with (way of paying, test card): while no clear answer came back (no network between the
 * browser and the web, a timeout, a 5xx) the key stays, a reload or a step back finds it, the pickers are locked, and
 * pressing again sends exactly the same key with exactly the same data (the backend answers the first result, so nothing
 * is charged twice). Any clear answer (paid, refused, failed, unknown) ends the attempt: the next one gets a new key. A
 * second click while the first call is still running is ignored. Hiding or disabling things here is comfort: the action
 * asks again and the backend decides.
 */
export function CheckoutForm({
  kind,
  planCode,
  priceId,
  seats = null,
  methods,
  payLabel,
  legal,
  couponPriceId = null,
  reviewHours = 0,
  proofLimits,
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
  /** The price a coupon is quoted against (`PAYMENTS.COUPONS` on, buy and renew only); `null`: no coupon field. */
  couponPriceId?: number | null;
  /** `PAYMENTS.MANUAL_REVIEW_HOURS`: the time a receipt takes to be reviewed. */
  reviewHours?: number;
  proofLimits?: ProofLimits;
}) {
  const t = useTranslations("billing.checkout");
  const locale = useLocale();
  const router = useRouter();
  const [pickedProvider, setPickedProvider] = useState(methods[0]?.provider ?? "");
  const [pickedCard, setPickedCard] = useState<string>(HOSTED);
  const [state, setState] = useState<CheckoutState | null>(null);
  const [quote, setQuote] = useState<CouponQuote | null>(null);
  const [pending, startTransition] = useTransition();
  const busy = useRef(false);

  // The attempt without a clear answer (its key and data), kept in the tab under the slot of this checkout. A reload or a
  // step back finds it there: it is repeated as it was, with the pickers locked. `memory` is the same attempt for a
  // browser that refuses the storage.
  const slot = attemptSlot({ kind, planCode, priceId, seats });
  const stored = useSyncExternalStore(
    subscribeAttempts,
    () => attemptSnapshot(slot),
    () => null,
  );
  const [memory, setMemory] = useState<Attempt | null>(null);
  const found = parseAttempt(stored);
  const kept =
    found !== null && methods.some((method) => method.provider === found.data.provider)
      ? found
      : memory;
  const locked = kept !== null;
  const shownState: CheckoutState | null = state ?? (locked ? { lost: true } : null);

  // While an attempt is kept, the way of paying shown is the one it was started with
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
  const fake = provider === FAKE_PROVIDER;
  const chosen = methods.find((method) => method.provider === provider);
  const couponAllowed = couponPriceId !== null && takesCoupon(kind) && kept === null;
  const labelOf = (name: string) => (t.has(`providers.${name}`) ? t(`providers.${name}`) : name);

  const pay = () => {
    if (busy.current || (kept === null && chosen === undefined)) return;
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
        provider,
        flow,
        token: direct ? card : null,
        coupon: couponAllowed ? (quote?.code ?? null) : null,
      },
      () => crypto.randomUUID(),
    );
    busy.current = true;
    // Kept BEFORE the call: a reload in the middle of it must find the same key and the same data
    writeAttempt(slot, attempt);
    setMemory(attempt);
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
        busy.current = false;
      }
    });
  };

  const retry = shown === "failed" || shown === "error" || shown === "lost";
  return (
    <div className="flex flex-col gap-5">
      {shownState === null ? null : (
        <CheckoutResult
          state={shownState}
          kind={kind}
          reviewHours={reviewHours}
          proofLimits={proofLimits}
          onOther={() => {
            setState(null);
          }}
        />
      )}
      {formStays(shown) ? (
        <>
          <RadioGroup
            label={t("method.label")}
            value={provider}
            onValueChange={setPickedProvider}
            options={methods.map((method) => ({
              value: method.provider,
              label: labelOf(method.provider),
              hint: method.renewsAutomatically ? t("method.auto") : t("method.manual"),
            }))}
            disabled={pending || locked}
          />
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
          {couponAllowed ? (
            <CouponField
              priceId={couponPriceId}
              seats={seats}
              applied={quote}
              onApplied={setQuote}
              disabled={pending}
              showTotal={kind !== "renew"}
            />
          ) : null}
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            loading={pending}
            disabled={chosen === undefined && !locked}
            onClick={pay}
            data-testid="checkout-pay"
          >
            {retry
              ? t("retry")
              : couponAllowed && quote !== null && kind === "buy"
                ? // The first charge with the coupon, as the backend quoted it
                  t("pay.now", { amount: formatMoney(quote.total, quote.currency, locale) })
                : payLabel}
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
