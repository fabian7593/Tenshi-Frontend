"use client";

import { Receipt } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { DataTable, type DataColumn, type DataFilter } from "@/components/ui";
import type { TableState } from "@/lib/table";
import { formatMoney } from "../money";
import { LIST_STATUSES } from "../payment-list-rules";
import { ADMIN_PAYMENTS_TABLE, FILTER_FLOWS, type AdminPaymentRow } from "../payments-admin-rules";
import { AdminPaymentsFilters } from "./admin-payments-filters";
import { PaidBy, PaidFor } from "./paid-by";
import { PaymentBadge } from "./payments-table";

/**
 * Every payment of the platform: search by reference, filters by state, provider, flow, account and day, sorting and
 * pages are done by the backend. A row opens the detail, where the actions are. With companies it names the company,
 * with the email of the person who paid under it; without them, the person.
 */
export function AdminPaymentsTable({
  rows,
  total,
  state,
  error,
  providers,
  single,
}: {
  rows: readonly AdminPaymentRow[];
  total: number;
  state: TableState;
  error?: boolean;
  /** The providers that can be filtered by: the ones the backend offers and the ones a payment already has. */
  providers: readonly string[];
  single: boolean;
}) {
  const t = useTranslations("billing.platformPayments");
  const status = useTranslations("billing.payments.status");
  const names = useTranslations("billing.checkout.providers");
  const flows = useTranslations("billing.platformPayments.flows");
  const purposes = useTranslations("billing.payments.purpose");
  const format = useFormatter();
  const locale = useLocale();
  const providerName = (name: string) => (names.has(name) ? names(name) : name);

  const columns: DataColumn<AdminPaymentRow>[] = [
    {
      id: "reference",
      header: t("columns.reference"),
      fixed: true,
      card: "title",
      cell: (row) => (
        <Link
          href={`/platform/payments/${String(row.id)}`}
          className="truncate font-semibold underline-offset-4 hover:underline"
        >
          {row.reference}
        </Link>
      ),
    },
    {
      id: "date",
      header: t("columns.date"),
      sortKey: "created_date",
      priority: 1,
      cell: (row) =>
        row.createdAt === null
          ? ""
          : format.dateTime(new Date(row.createdAt), { dateStyle: "medium" }),
    },
    {
      id: "amount",
      header: t("columns.amount"),
      sortKey: "amount",
      priority: 1,
      cell: (row) => formatMoney(row.amount, row.currency, locale),
    },
    {
      id: "status",
      header: t("columns.status"),
      sortKey: "status",
      priority: 1,
      cell: (row) => <PaymentBadge status={row.status} />,
    },
    {
      id: "provider",
      header: t("columns.provider"),
      sortKey: "provider",
      priority: 2,
      cell: (row) => providerName(row.provider),
    },
    {
      id: "flow",
      header: t("columns.flow"),
      priority: 3,
      cell: (row) =>
        row.flow !== null && flows.has(row.flow) ? flows(row.flow) : (row.flow ?? ""),
    },
    {
      id: "purpose",
      header: t("columns.purpose"),
      priority: 3,
      cell: (row) => (purposes.has(row.purpose) ? purposes(row.purpose) : row.purpose),
    },
    {
      id: "account",
      header: single ? t("columns.user") : t("columns.company"),
      priority: 2,
      cell: (row) =>
        row.company === null ? (
          <PaidBy payment={row} />
        ) : (
          <span className="block min-w-0">
            <PaidFor payment={row} />
            {row.payer === null ? null : (
              <span className="block truncate text-xs text-muted">{row.payer.email}</span>
            )}
          </span>
        ),
    },
    {
      id: "refunded",
      header: t("columns.refunded"),
      priority: 4,
      cell: (row) =>
        row.amountRefunded > 0 ? formatMoney(row.amountRefunded, row.currency, locale) : "",
    },
  ];

  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: LIST_STATUSES.map((value) => ({ value, label: status(value) })),
    },
    {
      id: "provider",
      label: t("columns.provider"),
      options: providers.map((value) => ({ value, label: providerName(value) })),
    },
    {
      id: "flow",
      label: t("columns.flow"),
      options: FILTER_FLOWS.map((value) => ({ value, label: flows(value) })),
    },
  ];

  return (
    <DataTable
      label={t("title")}
      rows={rows}
      total={total}
      state={state}
      spec={ADMIN_PAYMENTS_TABLE}
      rowId={(row) => String(row.id)}
      rowLabel={(row) => row.reference}
      columns={columns}
      filters={filters}
      searchPlaceholder={t("search")}
      error={error}
      toolbar={<AdminPaymentsFilters state={state} spec={ADMIN_PAYMENTS_TABLE} />}
      empty={{ icon: Receipt, title: t("empty.title"), description: t("empty.body") }}
    />
  );
}
