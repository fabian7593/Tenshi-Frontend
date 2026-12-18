"use client";

import { Bell } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { Button, Card, EmptyState, InlineAlert, Pagination } from "@/components/ui";
import Link from "@/components/ui/link";
import { readAllAction, type BellItemView } from "../bell-actions";
import { setUnread } from "../bell-store";
import { NotificationRow } from "./notification-row";

const SIZES = [10, 25, 50] as const;

/** The full list of the person's notifications, paginated through the URL (`?page=&size=`). */
export function InboxList({
  items,
  total,
  unread,
  page,
  size,
  error,
}: {
  items: BellItemView[];
  total: number;
  unread: number;
  page: number;
  size: number;
  error: boolean;
}) {
  const t = useTranslations("notification.bell");
  const router = useRouter();
  const path = usePathname();
  const [readIds, setReadIds] = useState<ReadonlySet<number>>(new Set());
  const [all, setAll] = useState(false);
  const shown = items.map((item) =>
    all || readIds.has(item.id) ? { ...item, is_read: true } : item,
  );
  const go = (nextPage: number, nextSize: number) => {
    router.push(`${path}?page=${String(nextPage)}&size=${String(nextSize)}`);
  };
  if (error)
    return (
      <Card>
        <div className="flex flex-col items-start gap-3 p-5">
          <InlineAlert tone="danger">{t("error")}</InlineAlert>
          <Button
            variant="secondary"
            onClick={() => {
              router.refresh();
            }}
          >
            {t("retry")}
          </Button>
        </div>
      </Card>
    );
  const choose = (
    <Link href="/account/preferences#notices" className="text-sm text-accent hover:underline">
      {t("choose")}
    </Link>
  );
  if (total === 0)
    return (
      <EmptyState
        icon={Bell}
        title={t("emptyTitle")}
        description={t("emptyBody")}
        action={choose}
      />
    );
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        {choose}
        <Button
          variant="secondary"
          disabled={unread === 0 || all}
          onClick={() => {
            void readAllAction().then((ok) => {
              if (ok) {
                setAll(true);
                setUnread(0);
                router.refresh();
              }
            });
          }}
        >
          {t("markAll")}
        </Button>
      </div>
      <Card>
        <ul aria-label={t("list")} className="flex flex-col p-2">
          {shown.map((item) => (
            <li key={item.id}>
              <NotificationRow
                item={item}
                onRead={(id) => {
                  setReadIds((previous) => new Set(previous).add(id));
                  setUnread((count) => Math.max(0, count - 1));
                }}
              />
            </li>
          ))}
        </ul>
      </Card>
      <Pagination
        page={page}
        pageCount={Math.max(1, Math.ceil(total / size))}
        total={total}
        size={size}
        sizes={SIZES}
        onPageChange={(next) => {
          go(next, size);
        }}
        onSizeChange={(next) => {
          go(1, next);
        }}
      />
    </div>
  );
}
