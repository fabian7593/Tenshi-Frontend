"use client";

import { ExternalLink } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { Button, DescriptionList, InlineAlert } from "@/components/ui";
import { cancelPaymentAction } from "../actions/payments";
import { joinSentences } from "@/lib/i18n/format";
import { formatMoney } from "../money";
import { actionsOf, isOpen, rejectionOf, type PaymentDetailView } from "../payment-list-rules";
import type { ProofLimits } from "../proof-rules";
import type { CancelEnd } from "../state";
import { ManualPayment } from "./manual-payment";
import { PaymentBadge } from "./payments-table";

/**
 * One payment: its state, amount, date and reference, and what the person may still do with it while it waits: go on to
 * the page of the provider, pay by hand (the instructions, the receipt upload and the state "in review") or cancel it.
 * A payment that was decided offers nothing. A try the provider refused is not an end while the payment still waits: it
 * says so and the person may try again. The page reads it again after every action; the backend decides.
 */
export function PaymentDetail({
  payment,
  canManage,
  reviewHours,
  proofLimits,
}: {
  payment: PaymentDetailView;
  canManage: boolean;
  reviewHours: number;
  proofLimits?: ProofLimits;
}) {
  const t = useTranslations("billing.payments");
  const providers = useTranslations("billing.checkout.providers");
  const reasons = useTranslations("billing.checkout.failure");
  // A rejected transfer says "rejected: <note>": the note is the reviewer's, never shown here
  const failureKey = (reason: string): string =>
    reason.startsWith("rejected") ? "rejected" : reasons.has(reason) ? reason : "generic";
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [failed, setFailed] = useState(false);
  /** Canceling found out that there was nothing to cancel: it was charged, or its provider does not say yet. */
  const [tooLate, setTooLate] = useState<Exclude<CancelEnd, "canceled"> | null>(null);
  const rejection = rejectionOf(payment.failureReason);
  // Once it is known that it was charged (or may have been), nothing beside it offers to pay or to try again
  const actions = actionsOf(payment, canManage && tooLate === null);
  const instructions = actions.manual ? payment.nextAction.manual : null;
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });

  const afterCancel = (end: CancelEnd) => {
    setTooLate(end === "canceled" ? null : end);
    router.refresh();
  };
  const cancel = () => {
    setFailed(false);
    startTransition(async () => {
      let end: CancelEnd | undefined;
      try {
        ({ end } = await cancelPaymentAction(payment.id));
      } catch {
        end = undefined;
      }
      if (end === undefined) setFailed(true);
      else afterCancel(end);
    });
  };

  return (
    <div className="flex flex-col gap-5" data-testid="payment-detail">
      <DescriptionList
        items={[
          {
            label: t("columns.reference"),
            value: <span className="font-semibold">{payment.reference}</span>,
          },
          { label: t("columns.status"), value: <PaymentBadge status={payment.status} /> },
          {
            label: t("columns.amount"),
            value: formatMoney(payment.amount, payment.currency, locale),
          },
          ...(payment.amountRefunded > 0
            ? [
                {
                  label: t("detail.refunded"),
                  value: formatMoney(payment.amountRefunded, payment.currency, locale),
                },
              ]
            : []),
          {
            label: t("columns.purpose"),
            value: t.has(`purpose.${payment.purpose}`)
              ? t(`purpose.${payment.purpose}`)
              : payment.purpose,
          },
          {
            label: t("columns.provider"),
            value: providers.has(payment.provider) ? providers(payment.provider) : payment.provider,
          },
          ...(payment.createdAt === null
            ? []
            : [{ label: t("columns.date"), value: day(payment.createdAt) }]),
          ...(payment.succeededAt === null
            ? []
            : [{ label: t("detail.paidOn"), value: day(payment.succeededAt) }]),
        ]}
      />
      {tooLate === null ? null : (
        <InlineAlert tone="warning">
          <p className="m-0" data-testid="payment-too-late">
            {t(`detail.${tooLate === "charged" ? "wasCharged" : "beingVerified"}`)}
          </p>
        </InlineAlert>
      )}
      {payment.failureReason === null ? null : isOpen(payment.status) ? (
        tooLate !== null ? null : (
          <InlineAlert tone="warning">
            <p className="m-0" data-testid="payment-last-try">
              {joinSentences(
                [t("detail.lastTry"), reasons(failureKey(payment.failureReason))],
                locale,
              )}
            </p>
          </InlineAlert>
        )
      ) : (
        <InlineAlert tone="danger">
          <p className="m-0" data-testid="payment-failure">
            {rejection.rejected
              ? rejection.note === null
                ? t("detail.rejected")
                : t("detail.rejectedWith", { reason: rejection.note })
              : reasons(failureKey(payment.failureReason))}
          </p>
          {rejection.rejected ? (
            <Button asChild variant="secondary" size="sm" className="mt-2 self-start">
              <Link
                href={payment.purpose === "renewal" ? "/billing" : "/billing/plans"}
                data-testid="payment-pay-again"
              >
                {t("detail.payAgain")}
              </Link>
            </Button>
          ) : null}
        </InlineAlert>
      )}
      {payment.amountRefunded > 0 ? (
        <InlineAlert tone="info">
          <p className="m-0" data-testid="payment-refund-note">
            {t("detail.refundNote", {
              amount: formatMoney(payment.amountRefunded, payment.currency, locale),
            })}
          </p>
        </InlineAlert>
      ) : null}
      {instructions !== null ? (
        <ManualPayment
          paymentId={payment.id}
          instructions={instructions}
          proofs={payment.proofs}
          reviewHours={reviewHours}
          proofLimits={proofLimits}
          onCanceled={afterCancel}
        />
      ) : (
        <div className="flex flex-wrap items-center gap-3">
          {actions.continueUrl === null ? null : (
            <Button asChild variant="primary">
              <a href={actions.continueUrl} data-testid="payment-continue">
                {t("detail.continue")}
                <ExternalLink aria-hidden="true" />
              </a>
            </Button>
          )}
          {actions.cancel ? (
            <Button
              variant="secondary"
              loading={pending}
              onClick={cancel}
              data-testid="payment-cancel"
            >
              {t("detail.cancel")}
            </Button>
          ) : null}
        </div>
      )}
      {failed ? (
        <p role="alert" className="m-0 text-[13px] font-medium text-danger">
          {t("detail.cancelFailed")}
        </p>
      ) : null}
    </div>
  );
}
