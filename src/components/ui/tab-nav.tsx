"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "./cn";
import { HScroll } from "./h-scroll";

export interface TabNavItem {
  href: string;
  label: string;
  /** Active only on this exact path (the first tab, whose path is the parent of the others). */
  exact?: boolean;
}

/** Links to the sections of one area (for example the pages of the account). It scrolls sideways when it must. */
export function TabNav({ items, label }: { items: readonly TabNavItem[]; label: string }) {
  const pathname = usePathname();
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
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "-mb-px flex min-h-11 items-center whitespace-nowrap rounded-t-md border-b-2 px-3.5 text-sm font-medium no-underline transition-colors duration-[var(--duration)] active:bg-surface-2",
                    active
                      ? "border-accent bg-accent-soft text-text"
                      : "border-transparent text-muted hover:bg-surface-hover hover:text-text",
                  )}
                >
                  {item.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </HScroll>
    </nav>
  );
}
