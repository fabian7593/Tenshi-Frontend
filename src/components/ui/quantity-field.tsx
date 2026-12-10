"use client";

import { Minus, Plus } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { FieldControlProps } from "./field";
import { cn } from "./cn";
import { parseNumber } from "./number-field";

export interface QuantityFieldProps extends Partial<FieldControlProps> {
  value: number;
  onValueChange: (value: number) => void;
  min?: number;
  max?: number;
  /** BCP 47 language that decides the separators of the number. */
  locale: string;
  /** Accessible name of the number ("People"). */
  label: string;
  /** Accessible names of the two buttons ("One person less", "One person more"). */
  lessLabel: string;
  moreLabel: string;
  disabled?: boolean;
  className?: string;
}

/**
 * How many of something: minus, the number and plus. The number can be typed too. It never leaves `min` and `max`: at an
 * end the button stays where it is and says it is off (`aria-disabled`), so the keyboard never loses its place.
 */
export function QuantityField({
  value,
  onValueChange,
  min = 1,
  max = Number.MAX_SAFE_INTEGER,
  locale,
  label,
  lessLabel,
  moreLabel,
  disabled = false,
  className,
  id,
  ...aria
}: QuantityFieldProps) {
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? new Intl.NumberFormat(locale).format(value);
  const move = (next: number) => {
    setDraft(null);
    const inside = Math.min(max, Math.max(min, Math.floor(next)));
    if (!disabled && inside !== value) onValueChange(inside);
  };
  const type = (text: string) => {
    setDraft(text);
    const typed = parseNumber(text, locale);
    // While it is being typed only a number that can be chosen counts; leaving the field puts the rest right
    if (
      typed !== null &&
      Number.isInteger(typed) &&
      typed >= min &&
      typed <= max &&
      typed !== value
    )
      onValueChange(typed);
  };
  return (
    <div
      className={cn(
        "inline-flex h-11 items-stretch overflow-hidden rounded-md border bg-surface-2 focus-within:border-accent",
        aria["aria-invalid"] === true ? "border-danger" : "border-border",
        disabled ? "opacity-60" : "",
        className,
      )}
    >
      <StepButton
        label={lessLabel}
        off={disabled || value <= min}
        onClick={() => {
          move(value - 1);
        }}
      >
        <Minus aria-hidden="true" />
      </StepButton>
      <input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        role="spinbutton"
        aria-label={label}
        aria-valuenow={value}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-describedby={aria["aria-describedby"]}
        aria-invalid={aria["aria-invalid"]}
        value={shown}
        disabled={disabled}
        onChange={(event) => {
          type(event.target.value);
        }}
        onFocus={(event) => {
          event.currentTarget.select();
        }}
        onBlur={(event) => {
          move(parseNumber(event.target.value, locale) ?? value);
        }}
        onKeyDown={(event) => {
          if (event.key === "ArrowUp" || event.key === "ArrowDown") {
            event.preventDefault();
            move(value + (event.key === "ArrowUp" ? 1 : -1));
          } else if (event.key === "Enter") {
            event.preventDefault();
            move(parseNumber(event.currentTarget.value, locale) ?? value);
          }
        }}
        className="w-16 min-w-0 -outline-offset-2 border-x border-border bg-transparent text-center text-[15px] font-semibold tabular-nums text-text disabled:cursor-not-allowed"
      />
      <StepButton
        label={moreLabel}
        off={disabled || value >= max}
        onClick={() => {
          move(value + 1);
        }}
      >
        <Plus aria-hidden="true" />
      </StepButton>
    </div>
  );
}

function StepButton({
  label,
  off,
  onClick,
  children,
}: {
  label: string;
  off: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      aria-disabled={off || undefined}
      onClick={onClick}
      className="inline-grid w-11 shrink-0 cursor-pointer place-items-center text-muted transition-colors duration-[var(--duration)] -outline-offset-2 aria-disabled:cursor-not-allowed aria-disabled:opacity-40 live:hover:bg-surface-hover live:hover:text-text live:active:bg-surface [&_svg]:size-[18px]"
    >
      {children}
    </button>
  );
}
