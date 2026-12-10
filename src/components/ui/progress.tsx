"use client";

import * as ProgressPrimitive from "@radix-ui/react-progress";
import { useFormatter } from "next-intl";
import { cn } from "./cn";

export interface ProgressProps {
  /** Accessible name. */
  label: string;
  /** 0 to 100. `null` means "working, unknown how long". */
  value: number | null;
  tone?: "accent" | "success" | "warning" | "danger";
  /** Show the percentage next to the bar. */
  showValue?: boolean;
  className?: string;
}

const toneClass = {
  accent: "bg-accent",
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
} as const;

/** A bar that shows how far a task is (or that it is working, with `value={null}`). */
export function Progress({
  label,
  value,
  tone = "accent",
  showValue = false,
  className,
}: ProgressProps) {
  const format = useFormatter();
  const clamped = value === null ? null : Math.min(100, Math.max(0, value));
  return (
    <div className={cn("flex items-center gap-3", className)}>
      <ProgressPrimitive.Root
        aria-label={label}
        value={clamped}
        max={100}
        className="relative h-2 w-full overflow-hidden rounded-full bg-surface-2"
      >
        <ProgressPrimitive.Indicator
          className={cn(
            "h-full rounded-full transition-[width] duration-[var(--duration)]",
            toneClass[tone],
            clamped === null ? "w-1/3 animate-pulse" : "",
          )}
          style={clamped === null ? undefined : { width: `${String(clamped)}%` }}
        />
      </ProgressPrimitive.Root>
      {showValue && clamped !== null ? (
        <span className="w-10 shrink-0 text-end text-[13px] tabular-nums text-muted">
          {format.number(Math.round(clamped) / 100, { style: "percent" })}
        </span>
      ) : null}
    </div>
  );
}
