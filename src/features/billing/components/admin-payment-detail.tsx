"use client";

import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "next/link";
import { useState } from "react";
import { Button, DescriptionList, InlineAlert } from "@/components/ui";
import { formatMoney } from "../money";
import { rejectionOf, type ReceiptView } from "../payment-list-rules";
import {
  adminActions,
  refundableOf,
  type AdminPaymentDetailView,
  type RefundView,
} from "../payments-admin-rules";
import { PaymentDialogs } from "./admin-payment-dialogs";
import {
  EventsSection,
  ProofsSection,
  ReceiptSection,
  RefundsSection,
} from "./admin-payment-sections";
import type { PaymentDialog } from "./payment-dialog-parts";
import { PaymentBadge } from "./payments-table";

/**
 * One payment for the platform: what it is, who paid it, what may still be done (decide a transfer, refund, close a
 * refund that stayed open) and its history (receipts uploaded, refunds, receipt, webhooks). Every amount and state is
 * the backend's: after each action the page reads them again, the web works out nothing but what is left to refund.
 */
export function AdminPaymentDetail({
  payment,
  receipt,
  canUpdate,
  manualOn,
  single,
}: {
  payment: AdminPaymentDetailView;
  /** `null`: no receipt was issued (the payment did not succeed, or it paid nothing). */
  receipt: ReceiptView | null;
  canUpdate: boolean;
  /** The transfer provider is on: only then a transfer can be approved or rejected here. */
  manualOn: boolean;
  single: boolean;
}) {
  const t = useTranslations("billing.platformPayments");
  const payments = useTranslations("billing.payments");
  const providers = useTranslations("billing.checkout.providers");
  const flows = useTranslations("billing.platformPayments.flows");
  const failures = useTranslations("billing.checkout.failure");
  const format = useFormatter();
  const locale = useLocale();
  const [dialog, setDialog] = useState<PaymentDialog | null>(null);
  const money = (minor: number) => formatMoney(minor, payment.currency, locale);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "long" });
  const actions = adminActions({ ...payment, refunds: payment.refunds }, { canUpdate, manualOn });
  const left = refundableOf(payment, payment.refunds);
  const rejection = rejectionOf(payment.failureReason);
  const open = (next: PaymentDialog) => () => {
    setDialog(next);
  };

  return (
    <div className="flex flex-col gap-5" data-testid="admin-payment-detail">
      <DescriptionList
        items={[
          {
            label: t("columns.reference"),
            value: <span className="font-semibold">{payment.reference}</span>,
          },
          { label: t("columns.status"), value: <PaymentBadge status={payment.status} /> },
          { label: t("columns.amount"), value: money(payment.amount) },
          {
            label: t("detail.refunded"),
            value: (
              <span data-testid="admin-refunded">
                {money(payment.amountRefunded)}
                {left > 0 && payment.amountRefunded > 0
                  ? ` · ${t("detail.left", { amount: money(left) })}`
                  : ""}
              </span>
            ),
          },
          {
            label: t("columns.purpose"),
            value: payments.has(`purpose.${payment.purpose}`)
              ? payments(`purpose.${payment.purpose}`)
              : payment.purpose,
          },
          ...(payment.planCode === null
            ? []
            : [{ label: t("detail.plan"), value: payment.planCode }]),
          {
            label: t("columns.provider"),
            value:
              (providers.has(payment.provider) ? providers(payment.provider) : payment.provider) +
              (payment.flow !== null && flows.has(payment.flow) ? ` · ${flows(payment.flow)}` : ""),
          },
          ...(payment.userId === null
            ? []
            : [
                {
                  label: single ? t("columns.user") : t("columns.account"),
                  value: (
                    <Link
                      href={`/platform/users/${encodeURIComponent(payment.userId)}`}
                      className="font-mono text-xs underline-offset-4 hover:underline"
                    >
                      {payment.userId}
                    </Link>
                  ),
                },
              ]),
          ...(payment.createdAt === null
            ? []
            : [{ label: t("columns.date"), value: day(payment.createdAt) }]),
          ...(payment.succeededAt === null
            ? []
            : [{ label: t("detail.paidOn"), value: day(payment.succeededAt) }]),
        ]}
      />
      {payment.failureReason !== null ? (
        <InlineAlert tone="danger">
          <p className="m-0" data-testid="admin-failure">
            {rejection.rejected
              ? rejection.note === null
                ? t("detail.rejected")
                : t("detail.rejectedWith", { reason: rejection.note })
              : failures.has(payment.failureReason)
                ? failures(payment.failureReason)
                : payment.failureReason}
          </p>
        </InlineAlert>
      ) : null}
      {actions.approve || actions.reject || actions.refund ? (
        <div className="flex flex-wrap items-center gap-3" data-testid="admin-actions">
          {actions.approve ? (
            <Button
              variant="primary"
              data-testid="approve-open"
              onClick={open({ kind: "approve" })}
            >
              {t("approve.open")}
            </Button>
          ) : null}
          {actions.reject ? (
            <Button
              variant="secondary"
              data-testid="reject-open"
              onClick={open({ kind: "reject" })}
            >
              {t("reject.open")}
            </Button>
          ) : null}
          {actions.refund ? (
            <Button
              variant="secondary"
              data-testid="refund-open"
              onClick={open({ kind: "refund", left })}
            >
              {t("refund.open")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {payment.flow === "manual" && payment.status === "pending" && !manualOn ? (
        <InlineAlert tone="info">{t("detail.manualOff")}</InlineAlert>
      ) : null}
      <div className="grid items-start gap-5 lg:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          {payment.flow === "manual" || payment.proofs.length > 0 ? (
            <ProofsSection paymentId={payment.id} proofs={payment.proofs} />
          ) : null}
          <RefundsSection
            refunds={payment.refunds}
            canResolve={canUpdate}
            onResolve={(refund: RefundView) => {
              setDialog({ kind: "resolve", refund });
            }}
          />
        </div>
        <div className="flex min-w-0 flex-col gap-5">
          {receipt === null ? null : <ReceiptSection paymentId={payment.id} receipt={receipt} />}
          <EventsSection events={payment.events} />
        </div>
      </div>
      <PaymentDialogs
        dialog={dialog}
        payment={payment}
        onClose={() => {
          setDialog(null);
        }}
      />
    </div>
  );
}
