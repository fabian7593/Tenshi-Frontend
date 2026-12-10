import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { Badge, EmptyState } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import {
  actionNameOf,
  historyHref,
  LEDGER_TYPES,
  ledgerTypeKey,
  type ActionPriceView,
  type LedgerPage,
} from "../rules";

/**
 * The ledger: type chips (links, so the filter lives in the address and works without scripts), the movements of a page,
 * what each type means, and the previous and next page. Every number is the backend's. A movement of an action says its
 * name (the one of the price list) in place of the reason the backend wrote for the machine.
 */
export function HistoryList({
  page,
  type,
  prices = [],
}: {
  page: LedgerPage;
  /** The type filtered by (`null`: all). */
  type: string | null;
  /** The price list, for the names of the actions. */
  prices?: readonly ActionPriceView[];
}) {
  const t = useTranslations("credits.wallet.history");
  const types = useTranslations("credits.wallet.types");
  const help = useTranslations("credits.wallet.typeHelp");
  const format = useFormatter();
  const pages = Math.max(1, Math.ceil(page.total / page.size));
  const chip = (active: boolean) =>
    cn(
      "inline-flex min-h-8 items-center rounded-full border px-3 text-[13px] font-medium",
      active
        ? "border-accent bg-accent-soft text-text"
        : "border-border bg-surface text-muted hover:bg-surface-hover",
    );
  return (
    <div className="flex flex-col gap-4" data-testid="history">
      <nav aria-label={t("filterLabel")} className="flex flex-wrap gap-2">
        <Link
          href={historyHref(null, 1)}
          className={chip(type === null)}
          aria-current={type === null ? "page" : undefined}
          data-testid="history-chip-all"
        >
          {t("all")}
        </Link>
        {LEDGER_TYPES.map((item) => (
          <Link
            key={item}
            href={historyHref(item, 1)}
            className={chip(type === item)}
            aria-current={type === item ? "page" : undefined}
            data-testid={`history-chip-${item}`}
          >
            {types(item)}
          </Link>
        ))}
      </nav>
      {type === null ? null : (
        <p className="m-0 text-sm text-muted" data-testid="history-type-help">
          {help(ledgerTypeKey(type))}
        </p>
      )}
      {page.rows.length === 0 ? (
        <EmptyState title={t(type === null ? "emptyAll" : "empty")} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table
            className="w-full min-w-[34rem] border-collapse text-sm"
            data-testid="history-table"
          >
            <thead>
              <tr className="border-b border-border bg-surface text-left text-[13px] text-muted">
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("date")}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("type")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("amount")}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t("balance")}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t("reason")}
                </th>
              </tr>
            </thead>
            <tbody>
              {page.rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b border-border last:border-b-0"
                  data-testid="history-row"
                >
                  <td className="px-3 py-2 whitespace-nowrap">
                    {format.dateTime(new Date(row.createdAt), { dateStyle: "medium" })}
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
                    {row.amount > 0 ? "+" : ""}
                    {format.number(row.amount)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {format.number(row.balanceAfter)}
                  </td>
                  <td className="px-3 py-2 text-muted">
                    {actionNameOf(row.action, prices) ?? row.reason ?? ""}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <nav aria-label={t("pagination")} className="flex items-center justify-between gap-3">
          {page.page > 1 ? (
            <Link
              href={historyHref(type, page.page - 1)}
              className={chip(false)}
              rel="prev"
              data-testid="history-prev"
            >
              {t("previous")}
            </Link>
          ) : (
            <span />
          )}
          <span className="text-[13px] text-muted" data-testid="history-page">
            {t("page", { page: page.page, pages })}
          </span>
          {page.page < pages ? (
            <Link
              href={historyHref(type, page.page + 1)}
              className={chip(false)}
              rel="next"
              data-testid="history-next"
            >
              {t("next")}
            </Link>
          ) : (
            <span />
          )}
        </nav>
      ) : null}
      <details className="text-sm text-muted">
        <summary className="cursor-pointer font-medium text-text">{t("explainTitle")}</summary>
        <dl className="m-0 mt-2 grid gap-1">
          {LEDGER_TYPES.map((item) => (
            <div key={item} className="flex flex-wrap gap-x-2">
              <dt className="font-semibold text-text">{types(item)}</dt>
              <dd className="m-0">{help(item)}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}
