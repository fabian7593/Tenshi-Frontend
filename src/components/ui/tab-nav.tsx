"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "./cn";
import { HScroll } from "./h-scroll";

export interface TabNavItem {
  href: string;
  label: string;
  /** Active only on this exact path (the first tab, whose path is the parent of the others). */
  exact?: boolean;
  /** A count shown next to the label (for example the invitations waiting), with the text a screen reader says. */
  badge?: { count: number; label: string };
}

/**
 * Links to the sections of one area (for example the pages of the account). It scrolls sideways when it must, and the
 * active tab is brought into view (on a phone it may sit past the edge).
 */
export function TabNav({ items, label }: { items: readonly TabNavItem[]; label: string }) {
  const pathname = usePathname();
  const activeRef = useRef<HTMLAnchorElement>(null);
  useEffect(() => {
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
  }, [pathname]);
  return (
    <nav aria-label={label}>
      <HScroll label={label} className="-mx-1 px-1">
        <ul className="m-0 flex w-max min-w-full list-none gap-1 border-b border-border p-0">
          {items.map((item) => {
            const active =
              pathname === item.href ||
              (item.exact !== true && pathname.startsWith(`${item.href}/`));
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
    </nav>
  );
}
