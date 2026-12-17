"use client";

import { Receipt } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { Badge, DataTable, type DataColumn, type DataFilter } from "@/components/ui";
import type { TableState } from "@/lib/table";
import { formatMoney } from "../money";
import { LIST_STATUSES, PAYMENTS_TABLE, toneOf, type PaymentRow } from "../payment-list-rules";

/** The state of a payment as a badge; only `succeeded` is green. The words are the web's, never the backend's. */
export function PaymentBadge({ status }: { status: string }) {
  const t = useTranslations("billing.payments.status");
  return (
    <Badge tone={toneOf(status)} data-testid="payment-status" data-status={status}>
      {t.has(status) ? t(status) : status}
    </Badge>
  );
}

/**
 * "My payments": the payments of the person (of the company, in a multi-company app), searched, filtered by state and
 * sorted by the backend. A row opens its detail. Only the amounts and states of the backend are shown.
 */
export function PaymentsTable({
  rows,
  total,
  state,
  error,
}: {
  rows: readonly PaymentRow[];
  total: number;
  state: TableState;
  error?: boolean;
}) {
  const t = useTranslations("billing.payments");
  const providers = useTranslations("billing.checkout.providers");
  const format = useFormatter();
  const locale = useLocale();
  const providerName = (name: string) => (providers.has(name) ? providers(name) : name);

  const columns: DataColumn<PaymentRow>[] = [
    {
      id: "reference",
      header: t("columns.reference"),
      fixed: true,
      card: "title",
      cell: (row) => (
        <Link
          href={`/billing/payments/${String(row.id)}`}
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
      id: "purpose",
      header: t("columns.purpose"),
      priority: 2,
      cell: (row) => (t.has(`purpose.${row.purpose}`) ? t(`purpose.${row.purpose}`) : row.purpose),
    },
    {
      id: "provider",
      header: t("columns.provider"),
      priority: 3,
      cell: (row) => providerName(row.provider),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: LIST_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })),
    },
  ];

  return (
    <DataTable
      label={t("title")}
      rows={rows}
      total={total}
      state={state}
      spec={PAYMENTS_TABLE}
      rowId={(row) => String(row.id)}
      rowLabel={(row) => row.reference}
      columns={columns}
      filters={filters}
      searchPlaceholder={t("search")}
      error={error}
      empty={{ icon: Receipt, title: t("empty.title"), description: t("empty.body") }}
    />
  );
}
