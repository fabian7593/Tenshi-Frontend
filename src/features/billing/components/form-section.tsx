"use client";

import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";

/**
 * One block of the plan editor. On a computer it is a card that is always open; on a phone its title folds it away, so
 * a long form does not become a long scroll (the keyboard opens and closes it as a native `details` does).
 */
export function FormSection({
  id,
  title,
  description,
  children,
}: {
  id: string;
  title: string;
  description?: string;
  children: ReactNode;
}) {
  return (
    <details
      open
      data-testid={`section-${id}`}
      className="group rounded-lg border border-border bg-surface"
    >
      <summary
        onClick={(event) => {
          // From the tablet width up the block is not foldable
          if (window.matchMedia("(min-width: 768px)").matches) event.preventDefault();
        }}
        className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 rounded-lg px-5 py-3 text-start md:cursor-default [&::-webkit-details-marker]:hidden"
      >
        <span className="flex min-w-0 flex-col gap-0.5">
          {/* A heading inside the summary, so the groups inside a section follow the order of the page */}
          <span role="heading" aria-level={2} className="text-[15px] font-semibold">
            {title}
          </span>
          {description === undefined ? null : (
            <span className="text-[13px] text-muted">{description}</span>
          )}
        </span>
        <ChevronDown
          className="size-4 shrink-0 text-muted transition-transform duration-[var(--duration)] group-open:rotate-180 md:hidden"
          aria-hidden="true"
        />
      </summary>
      <div className="flex flex-col gap-4 px-5 pb-5">{children}</div>
    </details>
  );
}
