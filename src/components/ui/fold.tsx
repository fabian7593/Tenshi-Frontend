import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface FoldProps {
  /** What is inside, in two or three words ("More options", "Technical details"). */
  title: ReactNode;
  /** At the right of the title (a count, for example). */
  aside?: ReactNode;
  defaultOpen?: boolean;
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}

/**
 * Something that is rarely needed, closed until it is opened. It is a native `details`: unlike the panel of an
 * `Accordion`, what is inside stays in the page, so the boxes of a form travel with it while it is closed.
 */
export function Fold({ title, aside, defaultOpen, className, bodyClassName, children }: FoldProps) {
  return (
    <details
      open={defaultOpen}
      className={cn("group rounded-md border border-border bg-surface", className)}
    >
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 rounded-md px-4 py-3 text-sm font-semibold hover:bg-surface-hover [&::-webkit-details-marker]:hidden">
        <span className="min-w-0">{title}</span>
        <span className="flex shrink-0 items-center gap-3">
          {aside}
          <ChevronDown
            className="size-4 text-muted transition-transform duration-[var(--duration)] group-open:rotate-180"
            aria-hidden="true"
          />
        </span>
      </summary>
      <div className={cn("px-4 pb-4", bodyClassName)}>{children}</div>
    </details>
  );
}
