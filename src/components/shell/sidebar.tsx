"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { cn, IconButton, VScroll } from "@/components/ui";
import { Logo } from "./logo";
import { NavList } from "./nav-list";
import { SearchEntry } from "./search-entry";
import { SpaceLine } from "./space-line";
import { frontendConfig } from "../../../tenshi-web.config";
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
  const poweredBy = collapsed ? null : (props.companyBrand?.poweredBy ?? null);
  const collapsible = frontendConfig.LAYOUT.SIDEBAR.COLLAPSIBLE;
  return (
    <aside
      data-collapsed={collapsed || undefined}
      className={cn(
        // The sidebar has its own colors (a template may make it dark inside the light theme): the tokens that
        // the menu entries use are re-pointed here, so no entry needs to know
        "sticky top-0 hidden h-dvh flex-col gap-4 overflow-hidden overscroll-contain border-e border-border bg-sidebar py-5 lg:flex",
        "[--accent:var(--sidebar-accent)] [--accent-soft:color-mix(in_srgb,var(--sidebar-accent)_14%,transparent)] [--surface-2:color-mix(in_srgb,var(--sidebar-text)_6%,transparent)] [--surface-hover:color-mix(in_srgb,var(--sidebar-text)_10%,transparent)] [--text-muted:var(--sidebar-muted)] [--text:var(--sidebar-text)]",
        collapsed ? "items-center px-2" : "px-3.5",
      )}
    >
      <Link
        href="/"
        aria-label={collapsed ? t("home") : undefined}
        className="shrink-0 rounded-md px-3 py-1 no-underline"
      >
        <Logo
          brand={props.companyBrand?.name ?? props.brand}
          image={props.companyBrand?.logo ?? null}
          withWordmark={!collapsed}
        />
      </Link>
      {collapsed ? null : (
        <SpaceLine
          space={props.space}
          beside={props.companyBrand?.name ?? props.brand}
          className="shrink-0"
        />
      )}
      <div className="w-full shrink-0 empty:hidden">
        <SearchEntry collapsed={collapsed} />
      </div>
      <VScroll className="-mx-1 px-1 py-2">
        <nav aria-label={t("mainMenu")} className="w-full">
          <NavList
            groups={props.groups}
            collapsed={collapsed}
            companyName={props.space?.name ?? null}
          />
        </nav>
      </VScroll>
      {poweredBy === null && !collapsible ? null : (
        // One row for both: every line here is a line less for the menu on a laptop screen
        <div
          data-testid="sidebar-foot"
          className={cn("flex w-full shrink-0 items-center gap-2", collapsed && "justify-center")}
        >
          {poweredBy === null ? null : (
            <p data-testid="powered-by" className="m-0 min-w-0 flex-1 px-3 text-xs text-muted">
              {t("poweredBy", { brand: poweredBy })}
            </p>
          )}
          {collapsible ? (
            <IconButton
              label={collapsed ? t("expandMenu") : t("collapseMenu")}
              aria-expanded={!collapsed}
              variant="ghost"
              onClick={onToggle}
              className="ms-auto shrink-0"
            >
              <Toggle aria-hidden="true" />
            </IconButton>
          ) : null}
        </div>
      )}
    </aside>
  );
}
