import { ArrowDownRight, ArrowUpRight } from "lucide-react";
import { cn } from "./cn";

export interface StatCardProps {
  label: string;
  /** The figure, already formatted for the language. */
  value: string;
  /** Change versus before, in percent (positive = up). */
  delta?: number;
  /** Formatted text of the change (for example "+12.5%"). */
  deltaText?: string;
  /** Text read by screen readers for the direction, for example "Up" or "Down". */
  deltaLabel?: string;
  /** When a lower figure is the good one (errors, cost). */
  lowerIsBetter?: boolean;
  /** Where the change is measured from, for example "vs last month". */
  caption?: string;
  className?: string;
}

/** A key figure with its change. Color is never the only signal: an arrow and the text say it too. */
export function StatCard({
  label,
  value,
  delta,
  deltaText,
  deltaLabel,
  lowerIsBetter = false,
  caption,
  className,
}: StatCardProps) {
  const up = delta !== undefined && delta > 0;
  const down = delta !== undefined && delta < 0;
  const good = lowerIsBetter ? down : up;
  const Arrow = down ? ArrowDownRight : ArrowUpRight;
  return (
    <div
      className={cn(
        "flex min-w-0 flex-col gap-1 rounded-md border border-border bg-surface p-4",
        className,
      )}
    >
      <p className="m-0 text-[13px] text-muted">{label}</p>
      <p className="m-0 truncate text-2xl font-semibold tabular-nums">{value}</p>
      {delta === undefined ? null : (
        <p className="m-0 flex flex-wrap items-center gap-x-2 text-[13px]">
          <span
            className={cn(
              "inline-flex items-center gap-1 font-medium",
              delta === 0 ? "text-muted" : good ? "text-success" : "text-danger",
            )}
          >
            {delta === 0 ? null : <Arrow className="size-4" aria-hidden="true" />}
            {deltaLabel === undefined ? null : <span className="sr-only">{deltaLabel}</span>}
            {deltaText}
          </span>
          {caption === undefined ? null : <span className="text-muted">{caption}</span>}
        </p>
      )}
    </div>
  );
}
