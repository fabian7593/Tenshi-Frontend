"use client";

import { Bell } from "lucide-react";
import { useTranslations } from "next-intl";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
  IconButton,
} from "@/components/ui";

/** The bell. There are no notifications yet (they arrive with their module): it opens an empty list. */
export function NotificationsButton({ variant = "default" }: { variant?: "default" | "filled" }) {
  const t = useTranslations("shell");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label={t("notifications")} variant={variant} tooltip={false}>
          <Bell aria-hidden="true" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-72">
        <p className="px-3 py-6 text-center text-sm text-muted">{t("notificationsEmpty")}</p>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
