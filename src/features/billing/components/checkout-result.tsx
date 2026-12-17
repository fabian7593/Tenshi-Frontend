"use client";

import { CheckCircle2, ShieldAlert } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, InlineAlert } from "@/components/ui";
import { cancelPaymentAction } from "../actions/payments";
import { useErrorText } from "@/lib/api-error/use-error-text";
import { joinSentences } from "@/lib/i18n/format";
import type { CheckoutKind } from "../checkout-rules";
import { resultKindOf } from "../checkout-result-rules";
import { returnPathOf } from "../frame-rules";
import type { CancelEnd, CheckoutState } from "../state";
import type { ProofLimits } from "../proof-rules";
import { ManualPayment } from "./manual-payment";
import { StripeAuthenticatePanel, StripeElementPanel, TestFramePanel } from "./provider-panels";

/**
 * What the checkout says after the button was pressed (see `resultKindOf`). A success is only the one the backend
 * confirmed (`succeeded`); everything the web cannot do yet is said as "not available here yet", never as a success.
 */
export function CheckoutResult({
  state,
  kind,
  onOther,
  paidOnce = false,
  reviewHours = 0,
  proofLimits,
}: {
  state: CheckoutState;
  kind: CheckoutKind;
  /** The person wants to pay another way: the payment that waits is canceled and the form comes back. */
  onOther: () => void;
  /** Nothing is charged again after this payment. */
  paidOnce?: boolean;
  /** The time the project promises to review a receipt (`PAYMENTS.MANUAL_REVIEW_HOURS`). */
  reviewHours?: number;
  proofLimits?: ProofLimits;
}) {
  const t = useTranslations("billing.checkout.result");
  const reasons = useTranslations("billing.checkout.failure");
  const seatText = useTranslations("billing.seats");
  const errors = useErrorText();
  const format = useFormatter();
  const locale = useLocale();
  const shown = resultKindOf(state);
  const outcome = state.outcome;

  const router = useRouter();

  // "Pay another way" with a payment that waits: it is canceled first, so nothing stays open. Canceling may find out that
  // it was already charged, or that its provider does not say: the person must NOT pay again, so the page that follows
  // that payment is opened. A failure to cancel does not keep them from choosing (the backend closes what nobody pays)
  const [leaving, setLeaving] = useState(false);
  const payment = outcome !== undefined && "payment" in outcome ? outcome.payment : null;
  const afterCancel = (end: CancelEnd) => {
    if (end === "canceled" || payment === null) onOther();
    else router.push(returnPathOf(payment.reference));
  };
  const other = () => {
    if (leaving) return;
    setLeaving(true);
    void (async () => {
      let end: CancelEnd = "canceled";
      try {
        if (payment !== null) end = (await cancelPaymentAction(payment.id)).end ?? "canceled";
      } catch {
        // nothing to do: the form comes back
      }
      setLeaving(false);
      afterCancel(end);
    })();
  };

  if (shown === "done" && outcome?.kind === "done" && kind === "pack")
    return (
      <div
        className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface p-5"
        data-testid="checkout-success"
        role="status"
      >
        <CheckCircle2 aria-hidden className="size-8 text-success" />
        <h2 className="m-0 font-display text-xl font-bold">{t("packTitle")}</h2>
        <p className="m-0 text-muted">{t("packBody")}</p>
        {outcome.payment === null ? null : (
          <p className="m-0 text-[13px] text-muted">
            {t("reference", { reference: outcome.payment.reference })}
          </p>
        )}
        <Button asChild variant="primary">
          <Link href="/credits" data-testid="checkout-to-credits">
            {t("toCredits")}
          </Link>
        </Button>
      </div>
    );
  if (shown === "done" && outcome?.kind === "done") {
    // Paid once: the backend counts months inside, and the end of the first one is not the end of the plan
    const until = paidOnce ? null : (state.until ?? null);
    const seats = state.seats ?? null;
    const words = kind === "trial" ? "trial" : outcome.payment === null ? "free" : "done";
    return (
      <div
        className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface p-5"
        data-testid="checkout-success"
        role="status"
      >
        <CheckCircle2 aria-hidden className="size-8 text-success" />
        <h2 className="m-0 font-display text-xl font-bold">{t(`${words}Title`)}</h2>
        <p className="m-0 text-muted">
          {until === null
            ? t("doneBody")
            : t(`${words}Until`, {
                date: format.dateTime(new Date(until), { dateStyle: "long" }),
              })}
        </p>
        {outcome.payment === null ? null : (
          <p className="m-0 text-[13px] text-muted">
            {t("reference", { reference: outcome.payment.reference })}
          </p>
        )}
        {seats === null ? null : (
          <p className="m-0 font-semibold" data-testid="checkout-seats-now">
            {seatText("have", { seats })}
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          {/* More seats are bought to bring somebody in: that is the next step */}
          {kind === "seats" ? (
            <Button asChild variant="primary">
              <Link href="/org/invitations" data-testid="checkout-to-invite">
                {seatText("invite")}
              </Link>
            </Button>
          ) : null}
          <Button asChild variant={kind === "seats" ? "secondary" : "primary"}>
            <Link href="/billing" data-testid="checkout-to-subscription">
              {t("toSubscription")}
            </Link>
          </Button>
        </div>
      </div>
    );
  }
  if (shown === "refunded" && outcome?.kind === "refunded")
    return (
      <InlineAlert tone="info">
        <div className="flex flex-col gap-2" data-testid="checkout-refunded" role="status">
          <p className="m-0 font-semibold">{t("refunded")}</p>
          <p className="m-0">{t("refundedBody", { reference: outcome.payment.reference })}</p>
          <Link className="underline underline-offset-4" href="/billing">
            {t("toSubscription")}
          </Link>
        </div>
      </InlineAlert>
    );
  if (shown === "redirect" && outcome?.kind === "redirect")
    return (
      <InlineAlert tone="info">
        <p className="m-0" role="status" data-testid="checkout-redirecting">
          {t("redirecting")}{" "}
          <a className="underline underline-offset-4" href={outcome.url}>
            {t("redirectLink")}
          </a>
        </p>
      </InlineAlert>
    );
  if (shown === "authenticate" && outcome?.kind === "authenticate")
    return <StripeAuthenticatePanel outcome={outcome} onOther={other} />;
  if (shown === "embedded" && outcome?.kind === "embedded")
    // A secret AND a publishable key is a provider with an SDK; otherwise the page of the provider is framed
    return outcome.clientSecret !== null && outcome.publishableKey !== null ? (
      <StripeElementPanel outcome={outcome} onOther={other} />
    ) : (
      <TestFramePanel outcome={outcome} onOther={other} />
    );
  if (shown === "manual" && outcome?.kind === "manual")
    return (
      <ManualPayment
        paymentId={outcome.payment.id}
        instructions={outcome.instructions}
        proofs={[]}
        reviewHours={reviewHours}
        proofLimits={proofLimits}
        onCanceled={afterCancel}
      />
    );
  if (shown === "unavailable")
    return (
      <InlineAlert tone="warning">
        <p className="m-0" data-testid="checkout-unavailable">
          {t("unavailable")}
        </p>
      </InlineAlert>
    );
  if (shown === "failed") {
    const reason = outcome?.kind === "failed" ? outcome.reason : null;
    return (
      <InlineAlert tone="danger">
        <p className="m-0" role="alert" data-testid="checkout-failed">
          {joinSentences(
            [
              t("failed"),
              reason !== null && reasons.has(reason) ? reasons(reason) : reasons("generic"),
            ],
            locale,
          )}
        </p>
      </InlineAlert>
    );
  }
  if (shown === "unknown" || shown === "blocked") {
    const reference = outcome?.kind === "unknown" ? outcome.reference : null;
    return (
      <InlineAlert tone="warning">
        <div className="flex flex-col gap-2" data-testid="checkout-unknown" role="status">
          <p className="m-0 font-semibold">{t("unknown")}</p>
          <p className="m-0">{t("unknownBody")}</p>
          <Link
            className="underline underline-offset-4"
            href={
              reference === null
                ? "/billing"
                : `/billing/return?payment=${encodeURIComponent(reference)}`
            }
          >
            {reference === null ? t("toSubscription") : t("followPayment")}
          </Link>
        </div>
      </InlineAlert>
    );
  }
  if (shown === "waiting")
    return (
      <InlineAlert tone="info">
        <p className="m-0" role="status" data-testid="checkout-waiting">
          {t("waiting")}
        </p>
      </InlineAlert>
    );
  if (shown === "trialUnavailable")
    return (
      <InlineAlert tone="info">
        <div className="flex flex-col gap-2" data-testid="checkout-trial-used">
          <p className="m-0">{t("trialUsed")}</p>
          <Link className="underline underline-offset-4" href="/billing/plans">
            {t("backToPlans")}
          </Link>
        </div>
      </InlineAlert>
    );
  if (shown === "nothingCharged")
    return (
      <InlineAlert tone="info">
        <div className="flex flex-col gap-2" data-testid="checkout-nothing-charged" role="status">
          <p className="m-0">{t("nothingCharged")}</p>
          <Link className="underline underline-offset-4" href="/billing">
            {t("toSubscription")}
          </Link>
        </div>
      </InlineAlert>
    );
  if (shown === "lost")
    return (
      <InlineAlert tone="warning">
        <p className="m-0" role="alert" data-testid="checkout-lost">
          {t("lost")}
        </p>
      </InlineAlert>
    );
  if (shown === "error")
    return (
      <InlineAlert tone="danger">
        <p className="m-0" role="alert" data-testid="checkout-error">
          <ShieldAlert aria-hidden className="me-1 inline size-4 align-text-bottom" />
          {errors.text(state.view)}
        </p>
      </InlineAlert>
    );
  return null;
}
