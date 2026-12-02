import type { ReactNode } from "react";
import { Breadcrumb, type Crumbs } from "./breadcrumb";
import { cn } from "./cn";

export interface PageHeaderProps {
  title: string;
  description?: string;
  /** Buttons at the right (or below on narrow screens). */
  actions?: ReactNode;
  /** Where the page is (Area, Section, Page); shown above the title. */
  crumbs?: Crumbs;
  /** Own breadcrumb element, for pages whose trail depends on the browser (the tab they are on). */
  trail?: ReactNode;
  className?: string;
}

/**
 * Title, description and actions of a page. On phones (under 768 px) it is the colored block of the structure
 * of option C: surface background, rounded bottom corners and the brand shadow, joined to the top bar.
 */
export function PageHeader({
  title,
  description,
  actions,
  crumbs,
  trail,
  className,
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        "flex flex-wrap items-end justify-between gap-4",
        "max-md:-mx-4 max-md:-mt-4 max-md:rounded-b-xl max-md:bg-surface max-md:px-4 max-md:pb-5 max-md:pt-4 max-md:shadow-[var(--head-shadow)]",
        className,
      )}
    >
      <div className="flex min-w-0 flex-col gap-1.5">
        {trail ?? (crumbs === undefined ? null : <Breadcrumb crumbs={crumbs} />)}
        <h1 className="font-display text-[22px] font-semibold md:text-[28px]">{title}</h1>
        {description === undefined ? null : (
          <p className="text-sm text-muted md:text-[15px]">{description}</p>
        )}
      </div>
      {actions === undefined ? null : <div className="flex flex-wrap gap-2.5">{actions}</div>}
    </div>
  );
}
