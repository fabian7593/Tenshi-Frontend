"use client";

import { Bell } from "lucide-react";
import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useState } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
  IconButton,
} from "@/components/ui";
import {
  loadBellAction,
  readAllAction,
  unreadCountAction,
  type BellItemView,
} from "@/features/notification/bell-actions";
import { setUnread, useUnread } from "@/features/notification/bell-store";
import { badgeText } from "@/features/notification/bell-url";
import { NotificationRow } from "@/features/notification/components/notification-row";

const REFRESH_MS = 60_000;

/** The bell: unread count (up to 9+), the last 10 when opened, mark one or all as read, and a link to the full list. */
export function NotificationsButton({ variant = "default" }: { variant?: "default" | "filled" }) {
  const t = useTranslations("shell");
  const unread = useUnread();
  const [items, setItems] = useState<BellItemView[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);

  // The count loads at the start and every 60 s while the tab is visible.
  useEffect(() => {
    let alive = true;
    const refresh = () => {
      unreadCountAction()
        .then((count) => {
          if (alive && count !== null) setUnread(count);
        })
        .catch(() => {
          // The count is a hint: a failed refresh keeps the last number.
        });
    };
    const first = window.setTimeout(refresh, 0);
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, REFRESH_MS);
    return () => {
      alive = false;
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, []);

  const loadList = useCallback(async () => {
    setFailed(false);
    try {
      const state = await loadBellAction(1, 10);
      if (state.ok) {
        setItems(state.items);
        setUnread(state.unread);
      } else {
        setFailed(true);
      }
    } catch {
      setFailed(true);
    }
  }, []);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) void loadList();
  };
  const markOne = (id: number) => {
    setItems(
      (list) => list?.map((row) => (row.id === id ? { ...row, is_read: true } : row)) ?? null,
    );
    setUnread((count) => Math.max(0, count - 1));
  };
  const markAll = async () => {
    if (await readAllAction()) {
      setItems((list) => list?.map((row) => ({ ...row, is_read: true })) ?? null);
      setUnread(0);
    }
  };
  const text = badgeText(unread);

  return (
    <DropdownMenu open={open} onOpenChange={onOpenChange}>
      <DropdownMenuTrigger asChild>
        <IconButton
          label={unread > 0 ? t("notificationsUnread", { count: unread }) : t("notifications")}
          variant={variant}
          tooltip={false}
        >
          <span className="relative inline-flex">
            <Bell aria-hidden="true" />
            {text === "" ? null : (
              <span
                data-testid="bell-count"
                data-count={text}
                aria-hidden="true"
                className="absolute -end-2 -top-2 grid min-h-4 min-w-4 place-items-center rounded-full bg-accent px-1 text-[10px] font-semibold leading-4 text-accent-contrast after:content-[attr(data-count)]"
              />
            )}
          </span>
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-80 max-w-[calc(100vw-2rem)]">
        <div className="flex items-center justify-between gap-2 px-3 py-2">
          <p className="text-sm font-semibold">{t("notifications")}</p>
          <DropdownMenuItem
            disabled={unread === 0}
            className="min-h-9 w-auto text-accent"
            onSelect={(event) => {
              event.preventDefault();
              void markAll();
            }}
          >
            {t("markAllRead")}
          </DropdownMenuItem>
        </div>
        <div className="max-h-96 overflow-y-auto scroll-thin">
          {failed ? (
            <div className="flex flex-col items-center gap-2 px-3 py-6 text-center text-sm text-muted">
              <p role="alert">{t("notificationsError")}</p>
              <DropdownMenuItem
                className="min-h-9 w-auto text-accent"
                onSelect={(event) => {
                  event.preventDefault();
                  void loadList();
                }}
              >
                {t("notificationsRetry")}
              </DropdownMenuItem>
            </div>
          ) : items === null ? (
            <p className="px-3 py-6 text-center text-sm text-muted">{t("notificationsLoading")}</p>
          ) : items.length === 0 ? (
            <p className="px-3 py-6 text-center text-sm text-muted">{t("notificationsEmpty")}</p>
          ) : (
            items.map((item) => <NotificationRow key={item.id} item={item} onRead={markOne} menu />)
          )}
        </div>
        <div className="border-t border-border px-3 py-1 text-center">
          <DropdownMenuItem asChild className="justify-center font-semibold text-accent">
            <Link href="/account/notifications">{t("viewAll")}</Link>
          </DropdownMenuItem>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
