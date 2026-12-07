"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/components/ui";
import type { PageInterval } from "../plan-rules";

/**
 * The selector "monthly / yearly" of the price page and of the screen that chooses the plan. It only says which
 * interval is chosen; the page that owns it decides what to draw.
 */
export function IntervalSwitch({
  intervals,
  value,
  onChange,
  saving,
}: {
  intervals: readonly PageInterval[];
  value: PageInterval;
  onChange: (value: PageInterval) => void;
  /** "Save up to N %", when some plan saves by paying a year at once. */
  saving: number | null;
}) {
  const t = useTranslations("billing.pricing");
  if (intervals.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center justify-center gap-3">
      <div
        role="group"
        aria-label={t("interval.label")}
        className="inline-flex rounded-full border border-border bg-surface p-1"
      >
        {intervals.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={value === option}
            onClick={() => {
              onChange(option);
            }}
            className={cn(
              "min-h-10 cursor-pointer rounded-full px-5 text-sm font-semibold transition-[color,background-color] duration-[var(--duration)]",
              value === option
                ? "bg-accent text-accent-contrast"
                : "text-muted hover:bg-surface-hover hover:text-text active:bg-surface-2",
            )}
          >
            {t(`interval.${option}`)}
          </button>
        ))}
      </div>
      {saving === null ? null : (
        <span className="text-sm text-muted">{t("interval.saving", { percent: saving })}</span>
      )}
    </div>
  );
}
