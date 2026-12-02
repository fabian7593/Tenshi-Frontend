import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Fragment } from "react";
import { frontendConfig } from "../../../tenshi-web.config";
import { cn } from "./cn";

export interface BreadcrumbItem {
  label: string;
  /** Where the segment goes. The last segment is the current page and has none. */
  href?: string;
}

export interface Crumbs {
  /** Accessible name of the `<nav>`. */
  label: string;
  items: readonly BreadcrumbItem[];
  /** Text of the single "back" link of phones ("Back to Users"). */
  backLabel?: string;
}

/**
 * Where the page is: Area, Section, Page. Every segment links to its page except the last one, which is the current
 * page. On a phone only a "back to <parent>" link shows, to save room.
 */
export function Breadcrumb({ crumbs, className }: { crumbs: Crumbs; className?: string }) {
  const { items } = crumbs;
  if (items.length === 0 || !frontendConfig.LAYOUT.BREADCRUMB) return null;
  const parent = items.length > 1 ? items[items.length - 2] : undefined;
  return (
    <nav aria-label={crumbs.label} className={cn("text-[13px] text-muted", className)}>
      <ol className="m-0 hidden list-none flex-wrap items-center gap-1.5 p-0 md:flex">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <Fragment key={`${index}-${item.label}`}>
              <li className="flex items-center">
                {last || item.href === undefined ? (
                  <span aria-current={last ? "page" : undefined} className="font-medium text-text">
                    {item.label}
                  </span>
                ) : (
                  <Link href={item.href} className="text-muted underline-offset-2 hover:text-text">
                    {item.label}
                  </Link>
                )}
              </li>
              {last ? null : (
                <li aria-hidden="true" className="flex items-center">
                  <ChevronRight className="size-3.5 rtl:rotate-180" />
                </li>
              )}
            </Fragment>
          );
        })}
      </ol>
      {parent?.href === undefined ? null : (
        <Link
          href={parent.href}
          data-testid="breadcrumb-back"
          className="inline-flex min-h-8 items-center gap-1 text-muted hover:text-text md:hidden"
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden="true" />
          {crumbs.backLabel ?? parent.label}
        </Link>
      )}
    </nav>
  );
}
