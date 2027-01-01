"use client";

import { Menu } from "lucide-react";
import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { cn, Sheet, VScroll } from "@/components/ui";
import { iconFor } from "./icons";
import { LanguageMenu } from "./language-menu";
import { activeEntryOf, NavList } from "./nav-list";
import { placementOf } from "./placement";
import { SearchEntry } from "./search-entry";
import { SpaceLine } from "./space-line";
import type { ShellProps } from "./types";
import { UserMenu } from "./user-menu";

/** Bottom bar of the phone: up to four entries (`mobile: "tab"`) and "More", which opens the full menu as a sheet. */
export function TabBar({ props }: { props: ShellProps }) {
  const t = useTranslations();
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const here = activeEntryOf(
    pathname,
    props.groups.flatMap((group) => group.entries),
  );
  const tabClasses =
    "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-md px-1 text-[11px] font-semibold text-muted no-underline transition-[color,background-color,transform] duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2 active:translate-y-px motion-reduce:active:translate-y-0";
  return (
    <>
      <nav
        aria-label={t("shell.mainMenu")}
        className="fixed inset-x-0 bottom-0 z-40 flex border-t border-border bg-surface px-2 pb-2 pt-1 md:hidden"
      >
        {props.tabs.map((entry) => {
          const Icon = iconFor(entry.icon);
          const active = entry.id === here?.id;
          return (
            <Link
              key={entry.id}
              href={entry.href}
              aria-current={active ? "page" : undefined}
              className={cn(
                tabClasses,
                active && "bg-accent-soft text-accent hover:bg-accent-soft hover:text-accent",
              )}
            >
              <Icon
                className={cn("size-5", active && "drop-shadow-[0_0_6px_var(--accent)]")}
                aria-hidden="true"
              />
              <span className="max-w-full truncate">{t(entry.labelKey)}</span>
            </Link>
          );
        })}
        <button
          type="button"
          className={tabClasses}
          aria-haspopup="dialog"
          aria-expanded={moreOpen}
          onClick={() => {
            setMoreOpen(true);
          }}
        >
          <Menu className="size-5" aria-hidden="true" />
          {t("shell.more")}
        </button>
      </nav>
      <Sheet open={moreOpen} onOpenChange={setMoreOpen} side="bottom" title={t("shell.more")}>
        <SpaceLine space={props.space} className="shrink-0" />
        <SearchEntry
          onOpen={() => {
            setMoreOpen(false);
          }}
        />
        <VScroll className="-mx-1 px-1 py-1">
          <nav aria-label={t("shell.fullMenu")}>
            <NavList
              groups={props.groups}
              companyName={props.space?.name ?? null}
              onNavigate={() => {
                setMoreOpen(false);
              }}
            />
          </nav>
        </VScroll>
        <div className="flex shrink-0 items-center justify-between gap-3 border-t border-border pt-4">
          {/* The language sits here when it belongs to the bar; otherwise it is in the account menu */}
          {placementOf("language") === "bar" ? (
            <LanguageMenu
              locale={props.locale}
              locales={props.locales}
              setPreference={props.actions.setPreference}
            />
          ) : (
            <span />
          )}
          <UserMenu
            user={props.user}
            actions={props.actions}
            locale={props.locale}
            locales={props.locales}
          />
        </div>
      </Sheet>
    </>
  );
}
