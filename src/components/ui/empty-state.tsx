import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface EmptyStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** The main action, when there is one. */
  action?: ReactNode;
  /** `h1` when the state is the whole page (the result of an email link), `h2` inside a page. */
  heading?: "h1" | "h2";
  className?: string;
}

/** Nothing to show yet: a quiet card with one sentence and, if it makes sense, one action. */
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  heading: Heading = "h2",
  className,
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center gap-4 rounded-lg border border-dashed border-border bg-surface px-6 py-14 text-center",
        className,
      )}
    >
      {Icon === undefined ? null : (
        <span className="grid size-14 place-items-center rounded-full bg-accent-soft text-accent shadow-glow">
          <Icon className="size-6" aria-hidden="true" />
        </span>
      )}
      <div className="flex max-w-sm flex-col gap-1.5">
        <Heading className="font-display text-lg font-semibold">{title}</Heading>
        {description === undefined ? null : <p className="text-sm text-muted">{description}</p>}
      </div>
      {action}
    </div>
  );
}
