"use client";

import { Plus, Tag } from "lucide-react";
import { useFormatter, useLocale, useTranslations } from "next-intl";
import { inLanguage } from "@/lib/i18n/translations";
import Link from "@/components/ui/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  Badge,
  Button,
  ConfirmDialog,
  DataTable,
  DropdownMenuItem,
  toast,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import { useErrorText } from "@/lib/api-error/use-error-text";
import type { TableState } from "@/lib/table";
import { archivePlanAction } from "../actions/plans";
import { PLANS_TABLE, PLAN_STATUSES, cheapestPrice, planActions } from "../list-rules";
import { formatMoney, withPeriod } from "../money";
import type { PlanView } from "../plan-rules";
import { usePeriodText } from "./use-period-text";

/** The plans of the platform: search, filters, subscribers, and a row that opens the editor. */
export function PlansTable({
  rows,
  total,
  state,
  error,
  permissions,
}: {
  rows: readonly PlanView[];
  total: number;
  state: TableState;
  error?: boolean;
  /** The permissions of the person that the list needs (the actions ask again on the server). */
  permissions: readonly string[];
}) {
  const t = useTranslations("billing.plans");
  const card = useTranslations("billing.card");
  const period = usePeriodText();
  const errors = useErrorText();
  const format = useFormatter();
  const locale = useLocale();
  const router = useRouter();
  const [archiving, setArchiving] = useState<PlanView | null>(null);
  const [failure, setFailure] = useState<string | undefined>(undefined);
  const [pending, startTransition] = useTransition();
  const has = (permission: string) => permissions.includes(permission);

  const archive = () => {
    if (archiving === null) return;
    startTransition(async () => {
      const result = await archivePlanAction(archiving.id);
      if (result.ok === true) {
        toast({ title: t("archived", { name: archiving.name }), tone: "success" });
        setArchiving(null);
        setFailure(undefined);
        router.refresh();
      } else setFailure(errors.text(result.view));
    });
  };

  const priceText = (plan: PlanView): string => {
    const price = cheapestPrice(plan);
    if (price === null) return card("free");
    return withPeriod(
      formatMoney(price.amount, price.currency, locale),
      period(price, price.perSeat),
    );
  };

  const columns: DataColumn<PlanView>[] = [
    {
      id: "name",
      header: t("columns.name"),
      sortKey: "name",
      fixed: true,
      card: "title",
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <Link href={`/platform/plans/${row.id}`} className="truncate font-semibold">
            {inLanguage(row.name, row.translations, locale)}
          </Link>
          {row.description === null ? null : (
            <span className="truncate text-xs text-muted">
              {inLanguage(row.description, row.translations, locale, "description")}
            </span>
          )}
        </span>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      sortKey: "status",
      priority: 1,
      cell: (row) => (
        <span className="flex flex-wrap items-center gap-1.5">
          <Badge tone={row.status === "active" ? "success" : "neutral"}>
            {t(`status.${row.status}`)}
          </Badge>
          {row.isDefault ? <Badge tone="accent">{t("default")}</Badge> : null}
        </span>
      ),
    },
    {
      id: "public",
      header: t("columns.public"),
      priority: 2,
      cell: (row) => (row.isPublic ? t("public.yes") : t("public.no")),
    },
    { id: "price", header: t("columns.price"), priority: 3, cell: priceText },
    {
      id: "subscribers",
      header: t("columns.subscribers"),
      priority: 2,
      cell: (row) =>
        row.trialSubscribers > 0
          ? t("subscribersWithTrial", {
              count: format.number(row.activeSubscribers),
              trial: format.number(row.trialSubscribers),
            })
          : format.number(row.activeSubscribers),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: PLAN_STATUSES.map((value) => ({ value, label: t(`status.${value}`) })),
    },
    {
      id: "is_public",
      label: t("columns.public"),
      options: [
        { value: "true", label: t("public.yes") },
        { value: "false", label: t("public.no") },
      ],
    },
  ];

  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={PLANS_TABLE}
        rowId={(row) => String(row.id)}
        rowLabel={(row) => row.name}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        toolbar={
          has("plan.create") ? (
            <Button asChild variant="primary">
              <Link href="/platform/plans/new">
                <Plus aria-hidden="true" />
                {t("new")}
              </Link>
            </Button>
          ) : null
        }
        empty={{ icon: Tag, title: t("empty.title"), description: t("empty.body") }}
        rowActions={(row) => {
          const actions = planActions(row, has);
          return (
            <>
              <DropdownMenuItem asChild>
                <Link href={`/platform/plans/${row.id}`}>
                  {actions.edit ? t("actions.edit") : t("actions.open")}
                </Link>
              </DropdownMenuItem>
              {actions.archive ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setFailure(undefined);
                    setArchiving(row);
                  }}
                >
                  {t("actions.archive")}
                </DropdownMenuItem>
              ) : null}
            </>
          );
        }}
      />
      <ConfirmDialog
        open={archiving !== null}
        onOpenChange={(open) => {
          if (!open) setArchiving(null);
        }}
        title={t("archive.title", { name: archiving?.name ?? "" })}
        description={t("archive.body")}
        confirmLabel={t("archive.confirm")}
        cancelLabel={t("archive.cancel")}
        confirmVariant="danger"
        pending={pending}
        error={failure}
        onConfirm={archive}
      />
    </>
  );
}
