"use client";

import Link from "./link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "./cn";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { HScroll } from "./h-scroll";

export interface TabNavItem {
  href: string;
  label: string;
  /** Active only on this exact path (the first tab, whose path is the parent of the others). */
  exact?: boolean;
  /** A count shown next to the label (for example the invitations waiting), with the text a screen reader says. */
  badge?: { count: number; label: string };
}

const isActive = (item: TabNavItem, pathname: string): boolean =>
  pathname === item.href || (item.exact !== true && pathname.startsWith(`${item.href}/`));

/** Every tab in a list, for when they do not fit: nobody has to find out that the strip moves sideways. */
function AllTabs({ items, pathname }: { items: readonly TabNavItem[]; pathname: string }) {
  const t = useTranslations("ui.tabs");
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        data-testid="all-tabs"
        className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-md border-0 bg-transparent px-3 text-sm font-medium text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text data-[state=open]:bg-surface-hover data-[state=open]:text-text"
      >
        {t("all")}
        <ChevronDown aria-hidden="true" className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-[min(32rem,70vh)] overflow-y-auto">
        {items.map((item) => (
          <DropdownMenuItem key={item.href} asChild>
            <Link
              href={item.href}
              aria-current={isActive(item, pathname) ? "page" : undefined}
              className="text-text no-underline aria-[current=page]:bg-accent-soft aria-[current=page]:font-semibold"
            >
              {item.badge?.label ?? item.label}
            </Link>
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/**
 * Links to the sections of one area (for example the pages of the account). When they do not fit, the strip scrolls
 * sideways with the active tab in view, and a button at its end opens them all in a list.
 */
export function TabNav({ items, label }: { items: readonly TabNavItem[]; label: string }) {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [cut, setCut] = useState(false);
  const showActive = useCallback(() => {
    // Only the strip moves sideways: never the page (a link to an anchor below keeps its place).
    const link = activeRef.current;
    if (link === null) return;
    const strip = link.closest<HTMLElement>(".hscroll");
    if (strip === null) return;
    if (strip.scrollWidth <= strip.clientWidth) return;
    const box = link.getBoundingClientRect();
    const frame = strip.getBoundingClientRect();
    const margin = 24;
    if (box.left < frame.left) strip.scrollLeft -= frame.left - box.left + margin;
    else if (box.right > frame.right) strip.scrollLeft += box.right - frame.right + margin;
  }, []);
  useEffect(() => {
    const list = listRef.current;
    const frame = list?.closest("nav");
    if (list === null || frame === null || frame === undefined) return;
    // Against the whole row, not the strip: the button takes room of the strip, and would make itself needed for ever
    const measure = () => {
      const tabs = [...list.children].reduce(
        (sum, tab) => sum + tab.getBoundingClientRect().width + 4,
        0,
      );
      setCut(tabs > frame.clientWidth + 4);
      // A window made narrower (or a phone turned) keeps the current tab in sight too
      showActive();
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(frame);
    observer.observe(list);
    return () => {
      observer.disconnect();
    };
  }, [items, showActive]);
  useEffect(() => {
    showActive();
  }, [pathname, cut, showActive]);
  return (
    <nav aria-label={label} className="flex min-w-0 items-start gap-1">
      <div className="min-w-0 flex-1">
        <HScroll label={label} className="-mx-1 px-1">
          <ul
            ref={listRef}
            className="m-0 flex w-max min-w-full list-none gap-1 border-b border-border p-0"
          >
            {items.map((item) => {
              const active = isActive(item, pathname);
              return (
                <li key={item.href}>
                  <Link
                    ref={active ? activeRef : undefined}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label={item.badge === undefined ? undefined : item.badge.label}
                    className={cn(
                      "-mb-px flex min-h-11 items-center whitespace-nowrap rounded-t-md border-b-2 px-3.5 text-sm font-medium no-underline transition-colors duration-[var(--duration)] active:bg-surface-2",
                      active
                        ? "border-accent bg-accent-soft text-text"
                        : "border-transparent text-muted hover:bg-surface-hover hover:text-text",
                    )}
                  >
                    {item.label}
                    {item.badge === undefined ? null : (
                      <span
                        aria-hidden="true"
                        data-testid="tab-badge"
                        className="ms-2 inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-accent px-1.5 text-xs font-semibold text-accent-contrast"
                      >
                        {item.badge.count}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </HScroll>
      </div>
      {cut ? <AllTabs items={items} pathname={pathname} /> : null}
    </nav>
  );
}
