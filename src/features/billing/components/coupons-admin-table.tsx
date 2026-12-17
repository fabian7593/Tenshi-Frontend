"use client";

import { Plus, Tag } from "lucide-react";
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
import {
  COUPONS_TABLE,
  COUPON_PERMISSIONS,
  COUPON_STATUSES,
  DISCOUNT_TYPES,
  couponActions,
  type CouponView,
} from "../coupon-admin-rules";
import { CouponDialogs, type CouponDialog } from "./coupon-dialogs";
import { CouponBadge, useDiscountText, useDurationText, useUsageText } from "./coupon-parts";

/**
 * Every coupon of the platform: search, filters, sorting and pages are the backend's. A row opens the editor; its menu
 * archives a coupon or deletes one nobody redeemed (a used coupon is archived, never deleted).
 */
export function CouponsAdminTable({
  rows,
  total,
  state,
  error,
  permissions,
}: {
  rows: readonly CouponView[];
  total: number;
  state: TableState;
  error?: boolean;
  /** The permissions of the person that the list needs (the actions ask again on the server). */
  permissions: readonly string[];
}) {
  const t = useTranslations("billing.platformCoupons");
  const states = useTranslations("billing.platformCoupons.state");
  const types = useTranslations("billing.platformCoupons.types");
  const format = useFormatter();
  const discount = useDiscountText();
  const duration = useDurationText();
  const usage = useUsageText();
  const [dialog, setDialog] = useState<CouponDialog | null>(null);
  const has = (permission: string) => permissions.includes(permission);

  const columns: DataColumn<CouponView>[] = [
    {
      id: "code",
      header: t("columns.code"),
      sortKey: "code",
      fixed: true,
      card: "title",
      cell: (row) => (
        <Link
          href={`/platform/coupons/${String(row.id)}`}
          className="truncate font-mono font-semibold underline-offset-4 hover:underline"
        >
          {row.code}
        </Link>
      ),
    },
    {
      id: "name",
      header: t("columns.name"),
      sortKey: "name",
      priority: 2,
      cell: (row) => row.name,
    },
    { id: "discount", header: t("columns.discount"), priority: 1, cell: (row) => discount(row) },
    { id: "duration", header: t("columns.duration"), priority: 3, cell: (row) => duration(row) },
    {
      id: "used",
      header: t("columns.used"),
      sortKey: "redeemed_count",
      priority: 1,
      cell: (row) => usage(row),
    },
    {
      id: "expires",
      header: t("columns.expires"),
      sortKey: "expires_at",
      priority: 2,
      cell: (row) =>
        row.expiresAt === null
          ? t("noEnd")
          : format.dateTime(new Date(row.expiresAt), { dateStyle: "medium" }),
    },
    {
      id: "status",
      header: t("columns.status"),
      sortKey: "status",
      priority: 1,
      cell: (row) => <CouponBadge coupon={row} />,
    },
    {
      id: "created",
      header: t("columns.created"),
      sortKey: "created_date",
      priority: 3,
      cell: (row) =>
        row.createdAt === null
          ? ""
          : format.dateTime(new Date(row.createdAt), { dateStyle: "medium" }),
    },
  ];
  const filters: DataFilter[] = [
    {
      id: "status",
      label: t("columns.status"),
      options: COUPON_STATUSES.map((value) => ({
        value,
        label: states(value),
      })),
    },
    {
      id: "discount_type",
      label: t("columns.discount"),
      options: DISCOUNT_TYPES.map((value) => ({ value, label: types(value) })),
    },
  ];

  return (
    <>
      <DataTable
        label={t("title")}
        rows={rows}
        total={total}
        state={state}
        spec={COUPONS_TABLE}
        rowId={(row) => String(row.id)}
        rowLabel={(row) => row.code}
        columns={columns}
        filters={filters}
        searchPlaceholder={t("search")}
        error={error}
        toolbar={
          has(COUPON_PERMISSIONS.create) ? (
            <Button asChild variant="primary">
              <Link href="/platform/coupons/new" data-testid="coupon-new">
                <Plus aria-hidden="true" />
                {t("new")}
              </Link>
            </Button>
          ) : null
        }
        empty={{ icon: Tag, title: t("empty.title"), description: t("empty.body") }}
        rowActions={(row) => {
          const actions = couponActions(row, has);
          return (
            <>
              <DropdownMenuItem asChild>
                <Link href={`/platform/coupons/${String(row.id)}`}>
                  {actions.edit ? t("actions.edit") : t("actions.open")}
                </Link>
              </DropdownMenuItem>
              {actions.archive ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog({ kind: "archive", coupon: row });
                  }}
                >
                  {t("actions.archive")}
                </DropdownMenuItem>
              ) : null}
              {actions.remove ? (
                <DropdownMenuItem
                  onSelect={() => {
                    setDialog({ kind: "delete", coupon: row });
                  }}
                >
                  {t("actions.delete")}
                </DropdownMenuItem>
              ) : null}
            </>
          );
        }}
      />
      <CouponDialogs
        dialog={dialog}
        onClose={() => {
          setDialog(null);
        }}
      />
    </>
  );
}
