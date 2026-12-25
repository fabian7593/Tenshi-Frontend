"use client";

import { useTranslations } from "next-intl";
import { Select, cn } from "@/components/ui";
import type { PayWay } from "../plan-rules";

/** More options than these do not fit in one line of a phone: they are a list. */
const MOST_BUTTONS = 3;

/**
 * The selector of the way of paying ("Monthly / Yearly / One payment") of the price page, of the screen that chooses the
 * plan and of the preview of the editor. It only says which one is chosen; the page that owns it decides what to draw.
 */
export function PayWaySwitch({
  ways,
  value,
  onChange,
  saving,
  align = "center",
}: {
  /** The options (`waysOf`); with none there is nothing to draw. */
  ways: readonly PayWay[];
  value: string | null;
  onChange: (key: string) => void;
  /** "Save up to N %", when some plan saves by paying several months at once. */
  saving: number | null;
  /** Under a title that starts at the left, it starts there too. */
  align?: "center" | "start";
}) {
  const t = useTranslations("billing.pricing");
  if (ways.length === 0) return null;
  const nameOf = ({ shape }: PayWay): string => {
    if (shape.kind === "once") return t("way.once");
    const { interval, count } = shape;
    if (shape.kind === "prepaid")
      return t(`way.prepaid.${interval}`, { count: count * shape.periods });
    return count === 1 ? t(`way.each.${interval}`) : t(`way.every.${interval}`, { count });
  };
  const options = ways.map((way) => ({ value: way.key, label: nameOf(way) }));
  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3",
        align === "center" ? "justify-center" : "justify-start",
      )}
      data-testid="pay-ways"
    >
      {options.length > MOST_BUTTONS ? (
        <Select
          label={t("way.label")}
          value={value ?? ""}
          onValueChange={onChange}
          options={options}
          className="w-64 max-w-full"
        />
      ) : (
        <div
          role="group"
          aria-label={t("way.label")}
          className="inline-flex max-w-full rounded-full border border-border bg-surface p-1"
        >
          {options.map((option) => (
            <button
              key={option.value}
              type="button"
              aria-pressed={value === option.value}
              onClick={() => {
                onChange(option.value);
              }}
              className={cn(
                "min-h-10 cursor-pointer rounded-full px-5 text-sm font-semibold transition-[color,background-color] duration-[var(--duration)]",
                options.length === MOST_BUTTONS && "max-sm:px-3",
                value === option.value
                  ? "bg-accent text-accent-contrast"
                  : "text-muted hover:bg-surface-hover hover:text-text active:bg-surface-2",
              )}
            >
              {option.label}
            </button>
          ))}
        </div>
      )}
      {saving === null ? null : (
        <span className="text-sm text-muted">{t("way.saving", { percent: saving })}</span>
      )}
    </div>
  );
}
