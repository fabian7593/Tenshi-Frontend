"use client";

import Link from "@/components/ui/link";
import { useFormatter, useTranslations } from "next-intl";
import { useState } from "react";
import {
  Badge,
  Button,
  DescriptionList,
  Dialog,
  Folded,
  type DescriptionItem,
} from "@/components/ui";
import { cn } from "@/components/ui/cn";
import {
  actionNameOf,
  ledgerTypeKey,
  ledgerUseOf,
  type ActionPriceView,
  type LedgerRow,
} from "../rules";

const STATUSES = ["succeeded", "pending", "failed", "refunded", "partially_refunded", "canceled"];
const WALLETS: Record<string, string> = {
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
  paypal: "PayPal",
};

/** How a purchase was paid: "Visa •••• 4242", "Apple Pay" or "PayPal"; `null` when the provider told nothing. */
function methodText(method: NonNullable<LedgerRow["payment"]>["method"]): string | null {
  if (method === null) return null;
  const brand = WALLETS[method.brand] ?? method.brand;
  const name = brand === "" ? "" : brand.charAt(0).toUpperCase() + brand.slice(1);
  return method.last4 === null ? name || null : `${name} •••• ${method.last4}`.trim();
}

/**
 * The rows of the ledger and the detail of one: a row opens it with a click, and its date is a button, so the keyboard
 * reaches it too. A purchase shows what was paid, how, and its receipt (the page and the PDF) for whoever reads receipts.
 */
export function HistoryRows({
  rows,
  prices,
  clientUse = false,
}: {
  rows: readonly LedgerRow[];
  prices: readonly ActionPriceView[];
  /** The space of a client whose agency pays: only what it used, without what was paid nor what is left. */
  clientUse?: boolean;
}) {
  const t = useTranslations("credits.wallet.history");
  const types = useTranslations("credits.wallet.types");
  const what = useTranslations("credits.wallet.what");
  const format = useFormatter();
  const [openId, setOpenId] = useState<number | null>(null);
  const open = rows.find((row) => row.id === openId) ?? null;
  const signed = (value: number) => `${value > 0 ? "+" : ""}${format.number(value)}`;
  /** What it was for: the action, in words, or what the platform wrote in a correction. */
  const meaningOf = (row: LedgerRow): string => {
    const use = ledgerUseOf(row);
    return actionNameOf(row, prices) ?? (use === null ? (row.reason ?? "") : what(use));
  };
  const detailOf = (row: LedgerRow): DescriptionItem[] => {
    const items: DescriptionItem[] = [
      { label: t("type"), value: types(ledgerTypeKey(row.type)) },
      { label: t("credits"), value: signed(row.amount) },
      {
        label: t("date"),
        value: format.dateTime(new Date(row.createdAt), {
          dateStyle: "medium",
          timeStyle: "short",
        }),
      },
    ];
    if (row.balanceAfter !== null)
      items.push({ label: t("balance"), value: format.number(row.balanceAfter) });
    if (row.availableAfter !== null)
      items.push({ label: t("detail.available"), value: format.number(row.availableAfter) });
    const use = meaningOf(row);
    if (use !== "") items.push({ label: t("reason"), value: use });
    if (row.usedBy !== null) items.push({ label: t("usedBy"), value: row.usedBy });
    const payment = row.payment;
    if (payment !== null) {
      items.push({ label: t("paid"), value: row.paid ?? payment.amountDisplay });
      const method = methodText(payment.method);
      if (method !== null) items.push({ label: t("detail.method"), value: method });
      items.push({
        label: t("detail.status"),
        value: STATUSES.includes(payment.status)
          ? t(`detail.statuses.${payment.status}`)
          : payment.status,
      });
      if (payment.reference !== null)
        items.push({ label: t("detail.reference"), value: payment.reference });
    }
    return items;
  };
  return (
    <>
      <tbody>
        {rows.map((row) => {
          const date = format.dateTime(new Date(row.createdAt), { dateStyle: "medium" });
          return (
            <tr
              key={row.id}
              className="cursor-pointer border-b border-border last:border-b-0 hover:bg-surface-hover"
              data-testid="history-row"
              onClick={() => {
                setOpenId(row.id);
              }}
            >
              <td className="px-3 py-2 whitespace-nowrap">
                <button
                  type="button"
                  className="cursor-pointer text-start text-text underline-offset-2 hover:underline focus-visible:underline"
                  aria-label={t("open", { date })}
                  aria-haspopup="dialog"
                  onClick={(event) => {
                    event.stopPropagation();
                    setOpenId(row.id);
                  }}
                >
                  {date}
                </button>
              </td>
              <td className="px-3 py-2">
                <Badge tone="neutral">{types(ledgerTypeKey(row.type))}</Badge>
              </td>
              <td
                className={cn(
                  "px-3 py-2 text-right font-semibold tabular-nums",
                  row.amount < 0 ? "text-danger" : "text-success",
                )}
              >
                {signed(row.amount)}
              </td>
              {clientUse ? null : (
                <td className="px-3 py-2 text-right tabular-nums" data-testid="history-paid">
                  {row.paid ?? row.payment?.amountDisplay ?? <span className="text-muted">—</span>}
                </td>
              )}
              {row.balanceAfter === null ? null : (
                <td className="px-3 py-2 text-right tabular-nums">
                  {format.number(row.balanceAfter)}
                </td>
              )}
              <td className="px-3 py-2 text-muted" data-testid="history-use">
                {row.usedBy === null ? meaningOf(row) : `${meaningOf(row)} · ${row.usedBy}`}
              </td>
            </tr>
          );
        })}
      </tbody>
      <Dialog
        open={open !== null}
        onOpenChange={(next) => {
          if (!next) setOpenId(null);
        }}
        title={t("detail.title")}
        footer={
          open?.payment?.receiptId == null ? null : (
            <div className="flex flex-wrap justify-end gap-2">
              <Button asChild variant="secondary">
                <Link href={`/billing/receipts/${encodeURIComponent(open.payment.receiptId)}`}>
                  {t("detail.receipt")}
                </Link>
              </Button>
              <Button asChild variant="primary">
                <a
                  href={`/billing/receipts/${encodeURIComponent(open.payment.receiptId)}/pdf`}
                  data-testid="history-receipt-pdf"
                >
                  {t("detail.pdf")}
                </a>
              </Button>
            </div>
          )
        }
      >
        {open === null ? null : (
          <div className="flex flex-col gap-3" data-testid="history-detail">
            <DescriptionList items={detailOf(open)} />
            {open.payment !== null && open.payment.receiptId === null ? (
              <p className="m-0 text-sm text-muted">{t("detail.noReceipt")}</p>
            ) : null}
            {ledgerUseOf(open) === null || (open.reason ?? "") === "" ? null : (
              <Folded title={t("detail.technical")}>
                <p className="m-0 font-mono text-[13px] break-all text-muted">{open.reason}</p>
              </Folded>
            )}
          </div>
        )}
      </Dialog>
    </>
  );
}
