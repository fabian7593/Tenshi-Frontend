"use client";

import { cn } from "./cn";

export interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Accessible name. */
  label: string;
  disabled?: boolean;
  className?: string;
}

/** An on/off control (`role="switch"`): Space or Enter flips it. */
export function Switch({ checked, onCheckedChange, label, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => {
        onCheckedChange(!checked);
      }}
      className={cn(
        "relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-[color,background-color,border-color,box-shadow] duration-[var(--duration)] hover:shadow-[0_0_0_4px_var(--accent-soft)] disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:shadow-none",
        checked
          ? "border-accent bg-accent hover:bg-accent-hover disabled:hover:bg-accent"
          : "border-border bg-surface-2 hover:border-accent disabled:hover:border-border",
        className,
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "size-5 rounded-full bg-text shadow-sm transition-transform duration-[var(--duration)]",
          checked
            ? "translate-x-[24px] bg-accent-contrast rtl:-translate-x-[24px]"
            : "translate-x-[3px] rtl:-translate-x-[3px]",
        )}
      />
    </button>
  );
}
