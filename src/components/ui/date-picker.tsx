"use client";

import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "./cn";

export interface DatePickerProps extends Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "type" | "value" | "onChange"
> {
  /** ISO date `YYYY-MM-DD`, or "" for none. */
  value: string;
  onValueChange: (value: string) => void;
  /** `datetime-local` also asks for the time. */
  kind?: "date" | "datetime-local";
  invalid?: boolean;
}

/**
 * A date field. It uses the browser's own picker (calendar, keyboard and screen readers come with it, in the
 * language of the browser) with the look of the system. The calendar icon follows the theme of the app (the
 * `color-scheme` of the page), not the one of the computer: with the other one it is black on a dark field.
 */
export const DatePicker = forwardRef<HTMLInputElement, DatePickerProps>(function DatePicker(
  { value, onValueChange, kind = "date", invalid = false, className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={kind}
      value={value}
      aria-invalid={invalid || undefined}
      onChange={(event) => {
        onValueChange(event.target.value);
      }}
      className={cn(
        "h-[46px] w-full min-w-0 cursor-pointer rounded-md border bg-surface-2 px-3.5 text-[15px] text-text",
        "transition-colors duration-[var(--duration)] disabled:cursor-not-allowed disabled:opacity-60",
        invalid ? "border-danger" : "border-border hover:border-accent",
        className,
      )}
      {...props}
    />
  );
});
