"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { cn, IconButton, VScroll } from "@/components/ui";
import { Logo } from "./logo";
import { NavList } from "./nav-list";
import type { ShellProps } from "./types";

/** Sidebar of computers (1024 px and up): the areas as sections of one menu; it collapses to icons. */
export function Sidebar({
  props,
  collapsed,
  onToggle,
}: {
  props: ShellProps;
  collapsed: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations("shell");
  const Toggle = collapsed ? PanelLeftOpen : PanelLeftClose;
  return (
    <aside
      data-collapsed={collapsed || undefined}
      className={cn(
        "sticky top-0 hidden h-dvh flex-col gap-4 overflow-hidden overscroll-contain border-e border-border bg-surface py-5 lg:flex",
        collapsed ? "items-center px-2" : "px-3.5",
      )}
    >
      <Link
        href="/"
        aria-label={collapsed ? t("home") : undefined}
        className="shrink-0 rounded-md px-3 py-1 no-underline"
      >
        <Logo brand={props.brand} withWordmark={!collapsed} />
      </Link>
      <VScroll className="-mx-1 px-1 py-2">
        <nav aria-label={t("mainMenu")} className="w-full">
          <NavList groups={props.groups} collapsed={collapsed} />
        </nav>
      </VScroll>
      <div className={cn("flex w-full shrink-0 flex-col gap-1", collapsed && "items-center")}>
        <IconButton
          label={collapsed ? t("expandMenu") : t("collapseMenu")}
          aria-expanded={!collapsed}
          variant="ghost"
          onClick={onToggle}
          className="self-end"
        >
          <Toggle aria-hidden="true" />
        </IconButton>
      </div>
    </aside>
  );
}
