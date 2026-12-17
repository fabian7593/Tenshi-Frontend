"use client";

import { Bell, CreditCard, Info, ShieldCheck, type LucideIcon } from "lucide-react";
import Link from "@/components/ui/link";
import { useFormatter, useTranslations } from "next-intl";
import { DropdownMenuItem, cn } from "@/components/ui";
import { markReadAction, type BellItemView } from "../bell-actions";
import { internalPath } from "../bell-url";

/** The picture of each type of notification (`NOTIFICATIONS.TYPES`); a type of the project's own shows the bell. */
const TYPE_ICONS: Readonly<Record<string, LucideIcon>> = {
  BILLING: CreditCard,
  SECURITY: ShieldCheck,
  SYSTEM: Info,
};

const filled = (text: string | null | undefined): text is string =>
  text !== null && text !== undefined && text !== "";

/**
 * One notification: the icon of its type, its text, how long ago it came and whether it was read. When the backend sends
 * a page of this web (`action_url`) the whole line opens it and shows the words of its button. Opening it marks it read.
 */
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
  const type = item.type ?? "";
  const Icon = Object.hasOwn(TYPE_ICONS, type) ? (TYPE_ICONS[type] ?? Bell) : Bell;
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
        className="relative mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-surface-2 text-muted"
        data-testid="notification-icon"
        data-type={type}
      >
        <Icon className="size-4" />
        {unread ? (
          <span className="absolute -end-0.5 -top-0.5 size-2.5 rounded-full border-2 border-surface bg-accent" />
        ) : null}
      </span>
      <span className="flex min-w-0 flex-col gap-0.5 text-start">
        <span className={cn("truncate text-sm", unread ? "font-semibold" : "text-muted")}>
          {item.subject ?? item.notification_code ?? ""}
        </span>
        {filled(item.notification_message) ? (
          <span className="line-clamp-2 text-xs text-muted">{item.notification_message}</span>
        ) : null}
        {href !== null && filled(item.action_text) ? (
          <span className="text-xs font-semibold text-accent">{item.action_text}</span>
        ) : null}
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
