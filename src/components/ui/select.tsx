"use client";

import * as SelectPrimitive from "@radix-ui/react-select";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import { pageNonce } from "@/lib/security/page-nonce";
import { cn } from "./cn";

export interface SelectOption {
  value: string;
  label: string;
  /** The language of the label when it is not the one of the page (the names of a language picker). */
  lang?: string;
}

export interface SelectProps {
  /** Accessible name of the control. */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  name?: string;
  /** Id of the trigger, so a `<label htmlFor>` (the `Field`) points at it. */
  id?: string;
  disabled?: boolean;
  className?: string;
  /** The help and the error of its `Field`. */
  "aria-describedby"?: string;
  "aria-invalid"?: true;
}

/** A list of options in a popover, with the keyboard behavior of a native select. */
export function Select({
  label,
  value,
  onValueChange,
  options,
  placeholder,
  name,
  id,
  disabled,
  className,
  "aria-describedby": describedBy,
  "aria-invalid": invalid,
}: SelectProps) {
  return (
    <SelectPrimitive.Root
      value={value}
      onValueChange={onValueChange}
      name={name}
      disabled={disabled}
    >
      <SelectPrimitive.Trigger
        id={id}
        aria-label={label}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        className={cn(
          "inline-flex h-[46px] w-full items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3.5 text-[15px] text-text transition-colors duration-[var(--duration)] hover:border-accent data-[state=open]:border-accent disabled:opacity-50 disabled:hover:border-border",
          className,
        )}
      >
        {/* One line always: a longer language makes the control wider, never two lines high */}
        <span className="min-w-0 truncate text-start">
          <SelectPrimitive.Value placeholder={placeholder} />
        </span>
        <SelectPrimitive.Icon className="shrink-0">
          <ChevronDown className="size-4 text-muted" aria-hidden="true" />
        </SelectPrimitive.Icon>
      </SelectPrimitive.Trigger>
      <SelectPrimitive.Portal>
        <SelectPrimitive.Content
          position="popper"
          sideOffset={6}
          className="z-50 max-h-[var(--radix-select-content-available-height)] min-w-[var(--radix-select-trigger-width)] overflow-hidden rounded-md border border-border bg-surface p-1 shadow-pop animate-[tw-pop-in_var(--duration)_var(--ease)]"
        >
          {/* A list longer than the room there is scrolls, and these two say there is more */}
          <SelectPrimitive.ScrollUpButton className="grid h-6 shrink-0 cursor-default place-items-center text-muted">
            <ChevronUp className="size-4" aria-hidden="true" />
          </SelectPrimitive.ScrollUpButton>
          {/* The list hides its scrollbar with a <style> of its own: it needs the nonce of the page */}
          <SelectPrimitive.Viewport nonce={pageNonce()}>
            {options.map((option) => (
              <SelectPrimitive.Item
                key={option.value}
                value={option.value}
                className="relative flex min-h-10 cursor-pointer select-none items-center rounded-sm py-2 pe-3 ps-8 text-sm outline-none transition-colors duration-[var(--duration)] data-[highlighted]:bg-surface-hover data-[state=checked]:bg-accent-soft active:bg-accent-soft data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50"
              >
                <span className="absolute start-2 grid size-4 place-items-center">
                  <SelectPrimitive.ItemIndicator>
                    <Check className="size-4 text-accent" aria-hidden="true" />
                  </SelectPrimitive.ItemIndicator>
                </span>
                <SelectPrimitive.ItemText>
                  {option.lang === undefined ? (
                    option.label
                  ) : (
                    <span lang={option.lang}>{option.label}</span>
                  )}
                </SelectPrimitive.ItemText>
              </SelectPrimitive.Item>
            ))}
          </SelectPrimitive.Viewport>
          <SelectPrimitive.ScrollDownButton className="grid h-6 shrink-0 cursor-default place-items-center text-muted">
            <ChevronDown className="size-4" aria-hidden="true" />
          </SelectPrimitive.ScrollDownButton>
        </SelectPrimitive.Content>
      </SelectPrimitive.Portal>
    </SelectPrimitive.Root>
  );
}
