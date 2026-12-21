"use client";

import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { cn } from "@/components/ui";
import { FILTERS, type TaskFilter } from "../rules";

/** The filters of a list of tasks (every task, or one state), as links so the address keeps them. */
export function StateFilter({ href, current }: { href: string; current: TaskFilter }) {
  const t = useTranslations("jobs");
  return (
    <nav aria-label={t("filterLabel")}>
      <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
        {FILTERS.map((filter) => (
          <li key={filter}>
            <Link
              href={filter === "all" ? href : `${href}?state=${filter}`}
              aria-current={filter === current ? "page" : undefined}
              className={cn(
                "inline-flex min-h-9 items-center rounded-full border px-3 text-sm",
                filter === current
                  ? "border-accent bg-accent-soft font-semibold text-accent"
                  : "border-border text-muted hover:bg-surface-hover",
              )}
            >
              {t(`filter.${filter}`)}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
