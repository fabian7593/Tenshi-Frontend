"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { cn, Tooltip } from "@/components/ui";
import { usePalette } from "./command-center";
import { placementOf } from "./placement";

/**
 * The search at the top of the menu, when it is not in the top bar (`LAYOUT.TOPBAR.SEARCH` false): it opens the same palette
 * as Ctrl+K, as Linear and Notion do. [onOpen] closes the sheet that holds it first.
 */
export function SearchEntry({
  collapsed = false,
  onOpen,
}: {
  collapsed?: boolean;
  onOpen?: () => void;
}) {
  const t = useTranslations("shell");
  const palette = usePalette();
  if (placementOf("search") !== "elsewhere") return null;
  const button = (
    <button
      type="button"
      data-testid="menu-search"
      onClick={() => {
        onOpen?.();
        palette.open();
      }}
      aria-keyshortcuts="Control+K Meta+K"
      aria-label={collapsed ? t("search") : undefined}
      className={cn(
        "flex min-h-11 w-full items-center gap-3 rounded-md border border-border px-3 text-sm font-medium text-muted transition-[color,background-color,transform] duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2 active:translate-y-px motion-reduce:active:translate-y-0",
        collapsed && "justify-center",
      )}
    >
      <Search className="size-[18px] shrink-0" aria-hidden="true" />
      {collapsed ? null : (
        <>
          <span>{t("search")}</span>
          <kbd className="ms-auto rounded-sm border border-border px-1.5 py-0.5 text-[11px] font-semibold text-muted max-md:hidden">
            Ctrl K
          </kbd>
        </>
      )}
    </button>
  );
  return collapsed ? (
    <Tooltip content={t("search")} side="right">
      {button}
    </Tooltip>
  ) : (
    button
  );
}
