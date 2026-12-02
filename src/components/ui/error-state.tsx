import { AlertTriangle, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface ErrorStateProps {
  icon?: LucideIcon;
  title: string;
  description?: string;
  /** Retry or go-back controls. */
  action?: ReactNode;
  /** Reference to quote to the operator (request id or error digest), never a stack or a secret. */
  reference?: string;
  referenceLabel?: string;
  /** `h1` when the state is the whole page (not found, error), `h2` inside a page. */
  heading?: "h1" | "h2";
  className?: string;
}

/** Something failed: what happened in one sentence and a way out (try again, go home). */
export function ErrorState({
  icon: Icon = AlertTriangle,
  title,
  description,
  action,
  reference,
  referenceLabel,
  heading: Heading = "h2",
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex flex-col items-center gap-4 rounded-lg border border-border bg-surface px-6 py-14 text-center",
        className,
      )}
    >
      <span className="grid size-14 place-items-center rounded-full bg-accent-2-soft text-accent-2">
        <Icon className="size-6" aria-hidden="true" />
      </span>
      <div className="flex max-w-sm flex-col gap-1.5">
        <Heading className="font-display text-lg font-semibold">{title}</Heading>
        {description === undefined ? null : <p className="text-sm text-muted">{description}</p>}
      </div>
      {action}
      {reference === undefined ? null : (
        <p className="text-xs text-muted">
          {referenceLabel} <code className="font-mono">{reference}</code>
        </p>
      )}
    </div>
  );
}
