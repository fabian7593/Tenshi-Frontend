"use client";

import Link from "next/link";
import { useFormatter, useTranslations } from "next-intl";
import { DropdownMenuItem, cn } from "@/components/ui";
import { markReadAction, type BellItemView } from "../bell-actions";
import { internalPath } from "../bell-url";

/** One notification: its text, how long ago it came and whether it was read. Opening it marks it read. */
export function NotificationRow({
  item,
  onRead,
  menu = false,
}: {
  item: BellItemView;
  onRead: (id: number) => void;
  /** Inside the bell menu: the row is a menu item (the menu stays open when it only marks as read). */
  menu?: boolean;
}) {
  const t = useTranslations("notification.bell");
  const format = useFormatter();
  const href = internalPath(item.action_url);
  const unread = item.is_read !== true;
  const open = () => {
    if (unread) {
      onRead(item.id);
      void markReadAction(String(item.id));
    }
  };
  const body = (
    <>
      <span
        aria-hidden="true"
        className={cn(
          "mt-1.5 size-2 shrink-0 rounded-full",
          unread ? "bg-accent" : "bg-transparent",
        )}
      />
      <span className="flex min-w-0 flex-col gap-0.5 text-start">
        <span className={cn("truncate text-sm", unread ? "font-semibold" : "text-muted")}>
          {item.subject ?? item.notification_code ?? ""}
        </span>
        {item.notification_message === null ||
        item.notification_message === undefined ||
        item.notification_message === "" ? null : (
          <span className="line-clamp-2 text-xs text-muted">{item.notification_message}</span>
        )}
        <span className="text-xs text-muted">
          {item.created_date === null || item.created_date === undefined
            ? null
            : format.relativeTime(new Date(item.created_date), new Date())}
          <span className="sr-only">{`, ${unread ? t("unread") : t("read")}`}</span>
        </span>
      </span>
    </>
  );
  const className =
    "flex w-full items-start gap-3 rounded-md px-3 py-2.5 hover:bg-surface-hover focus-visible:outline-2";
  const element =
    href === null ? (
      <button type="button" className={className} onClick={open}>
        {body}
      </button>
    ) : (
      <Link href={href} className={className} onClick={open}>
        {body}
      </Link>
    );
  return menu ? (
    <DropdownMenuItem
      asChild
      onSelect={(event) => {
        if (href === null) event.preventDefault();
      }}
    >
      {element}
    </DropdownMenuItem>
  ) : (
    element
  );
}
