"use client";

import * as RadioPrimitive from "@radix-ui/react-radio-group";
import type { FieldControlProps } from "./field";
import { cn } from "./cn";

export interface RadioOption {
  value: string;
  label: string;
  hint?: string;
  disabled?: boolean;
}

export interface RadioGroupProps extends Partial<FieldControlProps> {
  /** Accessible name of the group. */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly RadioOption[];
  name?: string;
  disabled?: boolean;
  orientation?: "vertical" | "horizontal";
  className?: string;
}

/** One choice among a few, all visible. Arrow keys move and select; Tab enters and leaves the group. */
export function RadioGroup({
  label,
  value,
  onValueChange,
  options,
  name,
  disabled,
  orientation = "vertical",
  className,
  id,
  ...aria
}: RadioGroupProps) {
  return (
    <RadioPrimitive.Root
      id={id}
      aria-label={label}
      aria-describedby={aria["aria-describedby"]}
      aria-invalid={aria["aria-invalid"]}
      aria-required={aria["aria-required"]}
      value={value}
      onValueChange={onValueChange}
      name={name}
      disabled={disabled}
      orientation={orientation}
      className={cn(
        "flex gap-x-6 gap-y-1",
        orientation === "vertical" ? "flex-col" : "flex-row flex-wrap",
        className,
      )}
    >
      {options.map((option) => {
        const itemId = `${id ?? name ?? "radio"}-${option.value}`;
        return (
          <div key={option.value} className="flex min-h-11 items-start gap-3 py-2.5">
            <RadioPrimitive.Item
              id={itemId}
              value={option.value}
              disabled={option.disabled}
              // 20 px drawn; the ::after ring makes the target 24 px for a finger (WCAG 2.5.8): 3 px out of the
              // 18 px inside the border
              className="relative mt-px flex size-5 shrink-0 cursor-pointer after:absolute after:-inset-[3px] after:rounded-full after:content-[''] items-center justify-center rounded-full border border-border bg-surface-2 transition-[border-color,box-shadow] duration-[var(--duration)] hover:border-accent hover:shadow-[0_0_0_4px_var(--accent-soft)] active:bg-accent-soft data-[state=checked]:border-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none"
            >
              <RadioPrimitive.Indicator className="size-2.5 rounded-full bg-accent" />
            </RadioPrimitive.Item>
            <label
              htmlFor={itemId}
              className={cn(
                "flex cursor-pointer flex-col text-sm",
                option.disabled === true || disabled === true
                  ? "cursor-not-allowed opacity-50"
                  : "",
              )}
            >
              <span className="font-medium">{option.label}</span>
              {option.hint === undefined ? null : (
                <span className="text-[13px] text-muted">{option.hint}</span>
              )}
            </label>
          </div>
        );
      })}
    </RadioPrimitive.Root>
  );
}
