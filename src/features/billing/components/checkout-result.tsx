"use client";

import { CheckCircle2, ShieldAlert } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "next/link";
import { Button, InlineAlert } from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { CheckoutKind } from "../checkout-rules";
import { resultKindOf } from "../checkout-result-rules";
import type { CheckoutState } from "../state";

/**
 * What the checkout says after the button was pressed (see `resultKindOf`). A success is only the one the backend
 * confirmed (`succeeded`); everything the web cannot do yet is said as "not available here yet", never as a success.
 */
export function CheckoutResult({ state, kind }: { state: CheckoutState; kind: CheckoutKind }) {
  const t = useTranslations("billing.checkout.result");
  const reasons = useTranslations("billing.checkout.failure");
  const errors = useErrorText();
  const format = useFormatter();
  const shown = resultKindOf(state);
  const outcome = state.outcome;

  if (shown === "done" && outcome?.kind === "done") {
    const until = state.until ?? null;
    return (
      <div
        className="flex flex-col items-start gap-3 rounded-lg border border-border bg-surface p-5"
        data-testid="checkout-success"
        role="status"
      >
        <CheckCircle2 aria-hidden className="size-8 text-success" />
        <h2 className="m-0 font-display text-xl font-bold">
          {kind === "trial" ? t("trialTitle") : t("doneTitle")}
        </h2>
        <p className="m-0 text-muted">
          {until === null
            ? t("doneBody")
            : kind === "trial"
              ? t("trialUntil", { date: format.dateTime(new Date(until), { dateStyle: "long" }) })
              : t("doneUntil", { date: format.dateTime(new Date(until), { dateStyle: "long" }) })}
        </p>
        {outcome.payment === null ? null : (
          <p className="m-0 text-[13px] text-muted">
            {t("reference", { reference: outcome.payment.reference })}
          </p>
        )}
        <Button asChild variant="primary">
          <Link href="/billing" data-testid="checkout-to-subscription">
            {t("toSubscription")}
          </Link>
        </Button>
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
  if (shown === "unavailable")
    // TODO(2c): 3-D Secure (`authenticate`), embedded forms and bank transfers (`manual_instructions`) arrive in phase 2c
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
          {t("failed")}{" "}
          {reason !== null && reasons.has(reason) ? reasons(reason) : reasons("generic")}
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
