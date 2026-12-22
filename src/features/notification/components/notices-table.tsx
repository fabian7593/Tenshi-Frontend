"use client";

import { Inbox, Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { Badge, Button, DataTable, type DataColumn, type DataFilter } from "@/components/ui";
import Link from "@/components/ui/link";
import type { TableState } from "@/lib/table";
import { NOTICE_ORIGINS, NOTICE_TABLE, type NoticeListRow } from "../notice-list";
import { useNoticeWords } from "./use-notice-words";

/** The notifications of the platform: what each one says, what it is about, how it arrives and whose text goes out. */
export function NoticesTable({
  rows,
  types,
  total,
  state,
  error,
  canCreate,
}: {
  rows: readonly NoticeListRow[];
  /** The types there are, for the filter. */
  types: readonly string[];
  total: number;
  state: TableState;
  error?: boolean;
  canCreate: boolean;
}) {
  const t = useTranslations("notification");
  const { typeWords } = useNoticeWords();
  const columns: DataColumn<NoticeListRow>[] = [
    {
      id: "title",
      header: t("columns.title"),
      sortKey: "title",
      fixed: true,
      card: "title",
      cell: (row) => (
        <Link href={`/platform/notification/${row.id}`} className="font-semibold">
          {row.title}
        </Link>
      ),
    },
    {
      id: "type",
      header: t("columns.type"),
      priority: 2,
      cell: (row) => (row.type === "" ? t("values.none") : typeWords(row.type)),
    },
    {
      id: "channel",
      header: t("columns.channel"),
      priority: 3,
      cell: (row) => t(row.byEmail ? "values.both" : "values.app"),
    },
    {
      id: "origin",
      header: t("columns.origin"),
      priority: 2,
      cell: (row) =>
        row.origin === "original" ? (
          <span className="text-muted">{t("values.origin.original")}</span>
        ) : (
          <Badge tone="accent">{t(`values.origin.${row.origin}`)}</Badge>
        ),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "type",
      label: t("columns.type"),
      options: types.map((value) => ({ value, label: typeWords(value) })),
    },
    {
      id: "origin",
      label: t("columns.origin"),
      options: NOTICE_ORIGINS.map((value) => ({ value, label: t(`values.origin.${value}`) })),
    },
  ];
  return (
    <DataTable
      label={t("title")}
      rows={rows}
      total={total}
      state={state}
      spec={NOTICE_TABLE}
      rowId={(row) => row.id}
      rowLabel={(row) => row.title}
      columns={columns}
      filters={filters}
      searchPlaceholder={t("search")}
      error={error}
      toolbar={
        canCreate ? (
          <Button asChild variant="primary">
            <Link href="/platform/notification/new">
              <Plus aria-hidden="true" />
              {t("new")}
            </Link>
          </Button>
        ) : undefined
      }
      empty={{ icon: Inbox, title: t("empty.title"), description: t("empty.body") }}
    />
  );
}
