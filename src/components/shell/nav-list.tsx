"use client";

import Link from "@/components/ui/link";
import { ChevronDown } from "lucide-react";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { cn, Tooltip } from "@/components/ui";
import { NAV_FOLDED_COOKIE } from "@/lib/session/cookies";
import type { ShellEntry, ShellGroup } from "./types";
import { iconFor } from "./icons";
import { navParts } from "./nav-groups";

/** True when `href` is the current page or one of its parents (the area home only matches itself). */
export function isActive(pathname: string, href: string, exact: boolean): boolean {
  return pathname === href || (!exact && pathname.startsWith(`${href}/`));
}

/**
 * The entry of the page that is open: its own page, a tab inside it, or the closest entry above a page that is not in the menu
 * (the editor of a plan is under the plans), so the menu always says where the person is. The home of an area, with other entries
 * below it, is only its own page.
 */
export function activeEntryOf<
  Entry extends { href: string; pageTabs?: readonly { href: string }[] },
>(pathname: string, entries: readonly Entry[]): Entry | null {
  const isHome = ({ href }: Entry) => entries.some((other) => other.href.startsWith(`${href}/`));
  const reached = entries.flatMap((entry) =>
    [
      { href: entry.href, exact: isHome(entry) },
      ...(entry.pageTabs ?? []).map((tab) => ({ href: tab.href, exact: false })),
    ]
      .filter(({ href, exact }) => isActive(pathname, href, exact))
      .map(({ href }) => ({ entry, length: href.length })),
  );
  return reached.sort((a, b) => b.length - a.length)[0]?.entry ?? null;
}

interface NavFold {
  folded: ReadonlySet<string>;
  toggle: (key: string) => void;
}

const NavFoldContext = createContext<NavFold>({ folded: new Set(), toggle: () => undefined });

/** The groups of the menu the person folded: shared by the sidebar, the drawer and "More", and kept in a cookie. */
export function NavFoldProvider({
  initial,
  children,
}: {
  initial: readonly string[];
  children: ReactNode;
}) {
  const [folded, setFolded] = useState<ReadonlySet<string>>(() => new Set(initial));
  const toggle = useCallback((key: string) => {
    setFolded((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      // Remembered for the next visit (a plain cookie, it holds no secret)
      document.cookie = `${NAV_FOLDED_COOKIE}=${encodeURIComponent([...next].join(","))}; Path=/; Max-Age=31536000; SameSite=Lax`;
      return next;
    });
  }, []);
  const value = useMemo(() => ({ folded, toggle }), [folded, toggle]);
  return <NavFoldContext.Provider value={value}>{children}</NavFoldContext.Provider>;
}

/** The menu: one list per area with its heading. Used by the sidebar and by the drawer. */
export function NavList({
  groups,
  onNavigate,
  collapsed = false,
  companyName = null,
}: {
  groups: readonly ShellGroup[];
  onNavigate?: () => void;
  /** Icons only (the sidebar collapsed): the name stays for screen readers and as a tooltip. */
  collapsed?: boolean;
  /** The company of the session: its section of the menu carries its name. */
  companyName?: string | null;
}) {
  const t = useTranslations();
  const pathname = usePathname();
  const { folded, toggle } = useContext(NavFoldContext);
  const list = useRef<HTMLDivElement>(null);
  // A menu longer than the screen shows where the person is: the entry of this page is never left out of sight
  useEffect(() => {
    list.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: "nearest" });
  }, [pathname]);
  const here = activeEntryOf(
    pathname,
    groups.flatMap((group) => group.entries),
  );
  const item = (entry: ShellEntry) => {
    const Icon = iconFor(entry.icon);
    const active = entry.id === here?.id;
    const label = t(entry.labelKey);
    const link = (
      <Link
        href={entry.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 scroll-my-14 items-center gap-3 rounded-md px-3 text-sm font-medium text-muted no-underline transition-[color,background-color,transform] duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2 active:translate-y-px motion-reduce:active:translate-y-0",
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
  };
  return (
    <div ref={list} className="flex flex-col gap-5">
      {groups.map((group) => {
        const headingId = `nav-area-${group.area}`;
        return (
          <div key={group.area} className="flex flex-col gap-0.5">
            <p
              id={headingId}
              className={cn(
                "mb-1.5 h-4 truncate px-3 text-[11px] font-semibold uppercase leading-4 tracking-[0.08em] text-muted",
                collapsed && "sr-only",
              )}
            >
              {group.area === "org" && companyName !== null
                ? companyName
                : t(`shell.areas.${group.area}`)}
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
              {navParts(group.area, group.entries).map((part) => {
                if (part.kind === "entry") return item(part.entry);
                const label = t(`shell.groups.${part.group}`);
                // Icons only: no fold, a thin line between the groups, as tall as the title of the group, so the icons
                // stay where they were when the menu collapses
                if (collapsed) {
                  return (
                    <li key={part.key} data-nav-group={part.key} className="mt-1">
                      <span className="sr-only">{label}</span>
                      <div aria-hidden="true" className="flex h-9 items-center justify-center">
                        <span className="h-px w-4 bg-border" />
                      </div>
                      <ul className="m-0 flex list-none flex-col gap-0.5 p-0">
                        {part.entries.map(item)}
                      </ul>
                    </li>
                  );
                }
                // The group of the page open now never hides it
                const holdsActive = part.entries.some((entry) => entry.id === here?.id);
                const open = !folded.has(part.key) || holdsActive;
                const listId = `nav-group-${part.key.replace(".", "-")}`;
                return (
                  <li key={part.key} data-nav-group={part.key} className="mt-1">
                    <button
                      type="button"
                      aria-expanded={open}
                      aria-controls={listId}
                      disabled={holdsActive}
                      onClick={() => {
                        toggle(part.key);
                      }}
                      className="flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-3 text-xs font-semibold text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text disabled:cursor-default disabled:hover:bg-transparent disabled:hover:text-muted"
                    >
                      <span>{label}</span>
                      <ChevronDown
                        aria-hidden="true"
                        className={cn(
                          "size-4 shrink-0 transition-transform duration-[var(--duration)] motion-reduce:transition-none",
                          !open && "-rotate-90",
                        )}
                      />
                    </button>
                    <ul
                      id={listId}
                      hidden={!open}
                      className="m-0 flex list-none flex-col gap-0.5 p-0"
                    >
                      {part.entries.map(item)}
                    </ul>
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
