import { FileText } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { EmptyState } from "@/components/ui";
import { formatMoney } from "../money";
import type { ReceiptRow } from "../payment-list-rules";

/** The receipts of the company, newest first: the number, the date, the total and what was given back. */
export function ReceiptsList({ rows }: { rows: readonly ReceiptRow[] }) {
  const t = useTranslations("billing.receipts");
  const format = useFormatter();
  const locale = useLocale();
  if (rows.length === 0)
    return <EmptyState icon={FileText} title={t("empty.title")} description={t("empty.body")} />;
  return (
    <ul
      className="m-0 flex list-none flex-col gap-2 p-0"
      aria-label={t("title")}
      data-testid="receipts-list"
    >
      {rows.map((row) => (
        <li key={row.id}>
          <Link
            href={`/billing/receipts/${String(row.id)}`}
            className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-surface px-4 py-3 text-sm transition-colors hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            data-testid="receipt-item"
          >
            <span className="flex flex-col">
              <span className="font-semibold">{row.number}</span>
              <span className="text-[13px] text-muted">
                {format.dateTime(new Date(row.issuedAt), { dateStyle: "medium" })}
              </span>
            </span>
            <span className="flex flex-col items-end">
              <span className="font-semibold">{formatMoney(row.total, row.currency, locale)}</span>
              {row.refundedTotal > 0 ? (
                <span className="text-[13px] text-muted">
                  {t("refunded", { amount: formatMoney(row.refundedTotal, row.currency, locale) })}
                </span>
              ) : null}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
