"use client";

import Link from "@/components/ui/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { cn, Tooltip } from "@/components/ui";
import type { ShellGroup } from "./types";
import { iconFor } from "./icons";

/** True when `href` is the current page or one of its parents (the area home only matches itself). */
export function isActive(pathname: string, href: string, exact: boolean): boolean {
  return pathname === href || (!exact && pathname.startsWith(`${href}/`));
}

/** True when the entry is the current page: its own page, or a tab inside it (and the pages under that tab). */
export function isEntryActive(
  pathname: string,
  entry: { href: string; pageTabs?: readonly { href: string }[] },
): boolean {
  return (
    isActive(pathname, entry.href, true) ||
    (entry.pageTabs ?? []).some((tab) => isActive(pathname, tab.href, false))
  );
}

/** The menu: one list per area with its heading. Used by the sidebar and by the drawer. */
export function NavList({
  groups,
  onNavigate,
  collapsed = false,
}: {
  groups: readonly ShellGroup[];
  onNavigate?: () => void;
  /** Icons only (the sidebar collapsed): the name stays for screen readers and as a tooltip. */
  collapsed?: boolean;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  return (
    <div className="flex flex-col gap-5">
      {groups.map((group) => {
        const headingId = `nav-area-${group.area}`;
        return (
          <div key={group.area} className="flex flex-col gap-0.5">
            <p
              id={headingId}
              className={cn(
                "mb-1.5 h-4 px-3 text-[11px] font-semibold uppercase leading-4 tracking-[0.08em] text-muted",
                collapsed && "sr-only",
              )}
            >
              {t(`shell.areas.${group.area}`)}
            </p>
            {collapsed && (
              <div
                aria-hidden="true"
                data-nav-separator=""
                className="mb-1.5 flex h-4 items-center justify-center"
              >
                <span className="h-px w-6 bg-border" />
              </div>
            )}
            <ul aria-labelledby={headingId} className="m-0 flex list-none flex-col gap-0.5 p-0">
              {group.entries.map((entry) => {
                const Icon = iconFor(entry.icon);
                const active = isEntryActive(pathname, entry);
                const label = t(entry.labelKey);
                const link = (
                  <Link
                    href={entry.href}
                    onClick={onNavigate}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex min-h-11 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted no-underline transition-[color,background-color,transform] duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2 active:translate-y-px motion-reduce:active:translate-y-0",
                      collapsed && "justify-center",
                      active &&
                        "bg-accent-soft text-text shadow-[inset_2px_0_0_var(--accent)] hover:bg-accent-soft hover:text-text",
                    )}
                  >
                    <Icon className="size-[18px] shrink-0" aria-hidden="true" />
                    <span className={cn(collapsed && "sr-only")}>{label}</span>
                  </Link>
                );
                return (
                  <li key={entry.id}>
                    {collapsed ? (
                      <Tooltip content={label} side="right">
                        {link}
                      </Tooltip>
                    ) : (
                      link
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        );
      })}
    </div>
  );
}
