"use client";

import { useState } from "react";
import { currencyDecimals } from "@/lib/i18n/currency";
import type { FieldControlProps } from "./field";
import { cn } from "./cn";

export interface NumberFieldProps extends Partial<FieldControlProps> {
  value: number | null;
  onValueChange: (value: number | null) => void;
  /** BCP 47 language that decides separators and the position of the symbol ("en", "es-CR"). */
  locale: string;
  /** An ISO 4217 code ("USD", "CRC") makes it a money field. */
  currency?: string;
  /** Fraction digits when not money. */
  maxFractionDigits?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  disabled?: boolean;
  /** Accessible name when there is no `<label>`. */
  label?: string;
  className?: string;
}

function separators(locale: string): { group: string; decimal: string } {
  const parts = new Intl.NumberFormat(locale).formatToParts(12345.6);
  return {
    group: parts.find((part) => part.type === "group")?.value ?? ",",
    decimal: parts.find((part) => part.type === "decimal")?.value ?? ".",
  };
}

/** Reads what a person typed in the format of the language; `null` when it is not a number. */
export function parseNumber(text: string, locale: string): number | null {
  const { group, decimal } = separators(locale);
  // A Japanese or Chinese keyboard writes full-width digits ("１２"): they are the same number
  const cleaned = text
    .normalize("NFKC")
    .replaceAll(/\s/g, "")
    .replaceAll(group, "")
    .replace(decimal, ".")
    .replaceAll(/[^\d.-]/g, "");
  if (cleaned === "" || cleaned === "-" || cleaned === ".") return null;
  const number = Number(cleaned);
  return Number.isFinite(number) ? number : null;
}

/** A number or money field: it shows the figure formatted for the language and keeps a real number as value. */
export function NumberField({
  value,
  onValueChange,
  locale,
  currency,
  maxFractionDigits = 2,
  min,
  max,
  placeholder,
  disabled,
  label,
  className,
  id,
  ...aria
}: NumberFieldProps) {
  const format = (n: number | null) =>
    n === null
      ? ""
      : new Intl.NumberFormat(
          locale,
          currency === undefined
            ? { maximumFractionDigits: maxFractionDigits }
            : {
                style: "currency",
                currency,
                minimumFractionDigits: currencyDecimals(currency),
                maximumFractionDigits: currencyDecimals(currency),
              },
        ).format(n);
  const [draft, setDraft] = useState<string | null>(null);
  const shown = draft ?? format(value);
  function commit(text: string) {
    let next = parseNumber(text, locale);
    if (next !== null && min !== undefined) next = Math.max(min, next);
    if (next !== null && max !== undefined) next = Math.min(max, next);
    setDraft(null);
    onValueChange(next);
  }
  return (
    <input
      id={id}
      type="text"
      inputMode="decimal"
      autoComplete="off"
      aria-label={label}
      aria-describedby={aria["aria-describedby"]}
      aria-invalid={aria["aria-invalid"]}
      aria-required={aria["aria-required"]}
      value={shown}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      onFocus={(event) => {
        event.currentTarget.select();
      }}
      onBlur={(event) => {
        commit(event.target.value);
      }}
      onKeyDown={(event) => {
        if (event.key === "Enter") commit(event.currentTarget.value);
      }}
      className={cn(
        "h-[46px] w-full min-w-0 rounded-md border bg-surface-2 px-3.5 text-[15px] tabular-nums text-text placeholder:text-muted/80",
        "transition-colors duration-[var(--duration)] hover:border-accent disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border",
        aria["aria-invalid"] === true ? "border-danger" : "border-border",
        className,
      )}
    />
  );
}
