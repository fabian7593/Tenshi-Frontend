"use client";

import { Gift, Receipt } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { useState } from "react";
import {
  Button,
  DataTable,
  DropdownMenuItem,
  type DataColumn,
  type DataFilter,
} from "@/components/ui";
import type { TableState } from "@/lib/table";
import { SUBSCRIPTIONS_TABLE, lastDayOf, rowActions, type SubscriptionRow } from "../admin-rules";
import { SUBSCRIPTION_STATUSES, stateOf } from "../subscription-rules";
import { AdminDialogs, type AdminDialog, type PlanChoice } from "./admin-dialogs";
import { ComplimentaryBadge } from "./complimentary-badge";
import { StateBadge } from "./state-badge";

/**
 * The subscriptions of everyone, for the platform: search and filters done by the backend, the company (or the user, in
 * a single-company app) with its owner, the plan, the state, the end of the period and how it renews. The menu of a row
 * and the button "Give a plan" open the same dialogs as the card of a company; each action asks again on the server.
 */
export function SubscriptionsTable({
  rows,
  total,
  state,
  error,
  permissions,
  plans,
  single,
  seatsOn,
}: {
  rows: readonly SubscriptionRow[];
  total: number;
  state: TableState;
  error?: boolean;
  /** The permissions of the person that the list needs (the actions ask again on the server). */
  permissions: readonly string[];
  plans: readonly PlanChoice[];
  single: boolean;
  /** The app counts the people of a company: a gift may say how many fit. */
  seatsOn: boolean;
}) {
  const t = useTranslations("billing.admin");
  const status = useTranslations("billing.subscription.state");
  const gift = useTranslations("billing.gift");
  const seats = useTranslations("billing.seats");
  const format = useFormatter();
  const [dialog, setDialog] = useState<AdminDialog | null>(null);
  const has = (permission: string) => permissions.includes(permission);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: "medium" });

  const columns: DataColumn<SubscriptionRow>[] = [
    {
      id: "who",
      header: single ? t("columns.user") : t("columns.company"),
      fixed: true,
      card: "title",
      cell: (row) =>
        !single && row.organizationId !== null ? (
          <Link
            href={`/platform/organizations/${row.organizationId}`}
            className="truncate font-semibold"
          >
            {row.organizationName ?? row.organizationId}
          </Link>
        ) : (
          <span className="truncate font-semibold">{row.ownerName ?? row.ownerEmail ?? ""}</span>
        ),
    },
    {
      id: "owner",
      header: t("columns.owner"),
      priority: 2,
      cell: (row) => (
        <span className="flex min-w-0 flex-col">
          <span className="truncate">{row.ownerName ?? ""}</span>
          <span className="truncate text-xs text-muted">{row.ownerEmail ?? ""}</span>
        </span>
      ),
    },
    {
      id: "plan",
      header: t("columns.plan"),
      priority: 1,
      cell: (row) => (
        <span className="block min-w-0">
          <span className="inline-flex flex-wrap items-center gap-2">
            {row.planName}
            {row.complimentary ? <ComplimentaryBadge /> : null}
          </span>
          {row.quantity === null ? null : (
            <span className="block text-xs text-muted">
              {seats("count", { seats: row.quantity })}
            </span>
          )}
        </span>
      ),
    },
    {
      id: "status",
      header: t("columns.status"),
      priority: 1,
      cell: (row) => <StateBadge state={stateOf(row)} />,
    },
    {
      id: "periodEnd",
      header: t("columns.periodEnd"),
      priority: 2,
      cell: (row) => {
        const last = lastDayOf(row);
        return last === null ? gift("noEnd") : day(last);
      },
    },
    {
      id: "renews",
      header: t("columns.renews"),
      priority: 3,
      cell: (row) =>
        row.complimentary
          ? gift("renews")
          : row.renewsAutomatically
            ? t("renews.yes")
            : t("renews.no"),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: SUBSCRIPTION_STATUSES.map((value) => ({
        value,
        label: status(value === "past_due" ? "pastDue" : value),
      })),
    },
    {
      id: "plan_code",
      label: t("columns.plan"),
      options: plans.map((plan) => ({ value: plan.code, label: plan.name })),
    },
  ];

  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={SUBSCRIPTIONS_TABLE}
        rowId={(row) => String(row.id)}
        rowLabel={(row) => row.organizationName ?? row.ownerName ?? row.ownerEmail ?? row.planName}
        columns={columns}
        filters={filters}
        searchPlaceholder={single ? t("searchSingle") : t("search")}
        error={error}
        toolbar={
          has("subscription.create") ? (
            <Button
              variant="primary"
              onClick={() => {
                setDialog({ kind: "give", target: null });
              }}
            >
              <Gift aria-hidden="true" />
              {t("give")}
            </Button>
          ) : null
        }
        empty={{ icon: Receipt, title: t("empty.title"), description: t("empty.body") }}
        rowActions={(row) => {
          const actions = rowActions(row, has);
          return (
            <>
              {actions.changePlan ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog({ kind: "change", row });
                  }}
                >
                  {t("actions.changePlan")}
                </DropdownMenuItem>
              ) : null}
              {actions.extend ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog({ kind: "extend", row });
                  }}
                >
                  {t("actions.extend")}
                </DropdownMenuItem>
              ) : null}
              {actions.cancelAtEnd ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog({ kind: "cancel", row });
                  }}
                >
                  {t("actions.cancelAtEnd")}
                </DropdownMenuItem>
              ) : null}
              {actions.endNow ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog({ kind: "end", row });
                  }}
                >
                  {t("actions.endNow")}
                </DropdownMenuItem>
              ) : null}
              {!single && row.organizationId !== null ? (
                <DropdownMenuItem asChild>
                  <Link href={`/platform/organizations/${row.organizationId}`}>
                    {t("actions.open")}
                  </Link>
                </DropdownMenuItem>
              ) : null}
            </>
          );
        }}
      />
      <AdminDialogs
        dialog={dialog}
        plans={plans}
        single={single}
        seatsOn={seatsOn}
        onClose={() => {
          setDialog(null);
        }}
      />
    </>
  );
}
