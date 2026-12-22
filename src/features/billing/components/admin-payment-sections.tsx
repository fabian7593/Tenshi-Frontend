"use client";

import { Download, ExternalLink } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, Folded } from "@/components/ui";
import { useFileAddress } from "@/lib/drawn-for/use-file-address";
import { formatBytes } from "@/lib/i18n/format";
import { formatMoney } from "../money";
import type { ReceiptView } from "../payment-list-rules";
import { hasPreview } from "../proof-rules";
import {
  refundIsOpen,
  refundTone,
  type AdminProofView,
  type EventView,
  type RefundView,
} from "../payments-admin-rules";

/** One block of the detail of a payment: a title and its content. */
function Section({
  title,
  testId,
  children,
}: {
  title: string;
  testId: string;
  children: React.ReactNode;
}) {
  return (
    <Card data-testid={testId}>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">{children}</CardContent>
    </Card>
  );
}

/** The receipts a customer uploaded for a transfer, with the file shown through the web (the token stays here). */
export function ProofsSection({
  paymentId,
  proofs,
}: {
  paymentId: number;
  proofs: readonly AdminProofView[];
}) {
  const t = useTranslations("billing.platformPayments.proofs");
  const fileOf = useFileAddress();
  const status = useTranslations("billing.platformPayments.proofs.status");
  const format = useFormatter();
  const locale = useLocale();
  return (
    <Section title={t("title")} testId="admin-proofs">
      {proofs.length === 0 ? <p className="m-0 text-sm text-muted">{t("none")}</p> : null}
      {proofs.map((proof) => {
        const href = fileOf(`/platform/payments/${String(paymentId)}/proofs/${String(proof.id)}`);
        return (
          <div key={proof.id} className="flex flex-col gap-2 rounded-md border border-border p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="min-w-0 truncate text-sm font-semibold">{proof.fileName}</span>
              <Badge tone="neutral">
                {status.has(proof.status) ? status(proof.status) : proof.status}
              </Badge>
            </div>
            <p className="m-0 text-[13px] text-muted">
              {t("meta", {
                size: formatBytes(proof.size, locale),
                date:
                  proof.createdAt === null
                    ? "-"
                    : format.dateTime(new Date(proof.createdAt), { dateStyle: "medium" }),
              })}
            </p>
            {hasPreview(proof.contentType) ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={href}
                alt={t("alt", { name: proof.fileName })}
                className="max-h-72 w-auto max-w-full rounded-md border border-border object-contain"
              />
            ) : null}
            <Button asChild variant="secondary" size="sm" className="self-start">
              <a href={href} target="_blank" rel="noreferrer" data-testid="proof-open">
                <ExternalLink aria-hidden="true" />
                {t("open")}
              </a>
            </Button>
            {proof.reviewNote !== null ? (
              <p className="m-0 text-sm">{t("note", { note: proof.reviewNote })}</p>
            ) : null}
          </div>
        );
      })}
    </Section>
  );
}

/**
 * The refunds of a payment as the backend keeps them. One the provider left open (`pending` or `unknown`) says why and
 * offers "Resolve", for the admin who checked the provider and knows what happened.
 */
export function RefundsSection({
  refunds,
  canResolve,
  onResolve,
}: {
  refunds: readonly RefundView[];
  canResolve: boolean;
  onResolve: (refund: RefundView) => void;
}) {
  const t = useTranslations("billing.platformPayments.refunds");
  const status = useTranslations("billing.platformPayments.refundStatus");
  const format = useFormatter();
  const locale = useLocale();
  return (
    <Section title={t("title")} testId="admin-refunds">
      {refunds.length === 0 ? <p className="m-0 text-sm text-muted">{t("none")}</p> : null}
      {refunds.map((refund) => (
        <div
          key={refund.id}
          className="flex flex-col gap-1.5 rounded-md border border-border p-3"
          data-testid="refund-item"
          data-status={refund.status}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-sm font-semibold">
              {formatMoney(refund.amount, refund.currency, locale)}
            </span>
            <Badge tone={refundTone(refund.status)} data-testid="refund-status">
              {status.has(refund.status) ? status(refund.status) : refund.status}
            </Badge>
          </div>
          <p className="m-0 text-[13px] text-muted">
            {refund.createdAt === null
              ? ""
              : format.dateTime(new Date(refund.createdAt), { dateStyle: "medium" })}
            {refund.reason === null || refund.reason === "" ? "" : ` · ${refund.reason}`}
          </p>
          {refundIsOpen(refund.status) ? (
            <div className="flex flex-col items-start gap-2">
              <p className="m-0 text-sm" data-testid="refund-open-help">
                {t(refund.status === "unknown" ? "unknownHelp" : "pendingHelp")}
              </p>
              {canResolve ? (
                <Button
                  variant="secondary"
                  size="sm"
                  data-testid="refund-resolve"
                  onClick={() => {
                    onResolve(refund);
                  }}
                >
                  {t("resolve")}
                </Button>
              ) : null}
            </div>
          ) : null}
          {refund.status === "failed" ? (
            <p className="m-0 text-sm text-danger">{t("failedHelp")}</p>
          ) : null}
        </div>
      ))}
    </Section>
  );
}

/** The receipt of the payment: its number, the total and the PDF (the web serves the file; the token stays here). */
export function ReceiptSection({
  paymentId,
  receipt,
}: {
  paymentId: number;
  receipt: ReceiptView;
}) {
  const t = useTranslations("billing.platformPayments.receipt");
  const fileOf = useFileAddress();
  const format = useFormatter();
  const locale = useLocale();
  return (
    <Section title={t("title")} testId="admin-receipt">
      <p className="m-0 text-sm">
        {t("line", {
          number: receipt.number,
          total: formatMoney(receipt.total, receipt.currency, locale),
          date: format.dateTime(new Date(receipt.issuedAt), { dateStyle: "medium" }),
        })}
      </p>
      {receipt.refunds.map((refund, index) => (
        <p key={`${String(index)}-${refund.date}`} className="m-0 text-sm text-muted">
          {t("refund", {
            amount: formatMoney(refund.amount, receipt.currency, locale),
            date: format.dateTime(new Date(refund.date), { dateStyle: "medium" }),
          })}
        </p>
      ))}
      <Button asChild variant="secondary" size="sm" className="self-start">
        <a
          href={fileOf(`/platform/payments/${String(paymentId)}/receipt`)}
          data-testid="admin-receipt-pdf"
        >
          <Download aria-hidden="true" />
          {t("download")}
        </a>
      </Button>
    </Section>
  );
}

/** The webhooks the provider sent for this payment, newest information last: what happened and how it was handled. */
/** The states of a webhook received (the backend's), each said in words. */
const EVENT_STATES: readonly string[] = ["received", "processed", "ignored", "failed"];
const EVENT_TONES: Record<string, "neutral" | "success" | "warning" | "danger"> = {
  processed: "success",
  ignored: "neutral",
  received: "warning",
  failed: "danger",
};

export function EventsSection({ events }: { events: readonly EventView[] }) {
  const t = useTranslations("billing.platformPayments.events");
  const format = useFormatter();
  return (
    <Section title={t("title")} testId="admin-events">
      {events.length === 0 ? <p className="m-0 text-sm text-muted">{t("none")}</p> : null}
      {events.map((event) => (
        <div key={event.id} className="flex flex-col gap-1 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Badge tone={EVENT_TONES[event.status] ?? "neutral"}>
              {EVENT_STATES.includes(event.status)
                ? t(`status.${event.status}`)
                : t("status.other")}
            </Badge>
            {event.receivedAt === null ? null : (
              <span className="text-[13px] text-muted">
                {format.dateTime(new Date(event.receivedAt), {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </span>
            )}
          </div>
          {/* What the provider called it and what failed are for whoever reads the logs: folded */}
          <Folded title={t("technical")}>
            <span className="font-mono text-xs break-all">
              {event.provider} · {event.type}
            </span>
            {event.error === null ? null : (
              <span className="text-xs break-words text-muted">{event.error}</span>
            )}
          </Folded>
        </div>
      ))}
    </Section>
  );
}
