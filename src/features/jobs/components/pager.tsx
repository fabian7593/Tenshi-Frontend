"use client";

import { useTranslations } from "next-intl";
import Link from "@/components/ui/link";
import { buttonVariants } from "@/components/ui";
import type { TaskFilter } from "../rules";

/** The address of a page of a list of tasks, with its filter. */
export function pageHref(base: string, filter: TaskFilter, page: number): string {
  const query = new URLSearchParams();
  if (filter !== "all") query.set("state", filter);
  if (page > 1) query.set("page", String(page));
  const text = query.toString();
  return text === "" ? base : `${base}?${text}`;
}

/** Previous and next page of a list of tasks, as links (the address keeps the filter). */
export function Pager({
  base,
  filter,
  page,
  pages,
}: {
  base: string;
  filter: TaskFilter;
  page: number;
  pages: number;
}) {
  const t = useTranslations("jobs");
  if (pages <= 1) return null;
  const link = buttonVariants({ variant: "secondary", size: "sm" });
  return (
    <nav
      aria-label={t("pagesLabel")}
      className="flex items-center justify-between gap-3 text-sm text-muted"
    >
      {page > 1 ? (
        <Link href={pageHref(base, filter, page - 1)} className={link}>
          {t("previous")}
        </Link>
      ) : (
        <span />
      )}
      <span>{t("pageOf", { page, pages })}</span>
      {page < pages ? (
        <Link href={pageHref(base, filter, page + 1)} className={link}>
          {t("next")}
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}
