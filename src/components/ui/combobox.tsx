"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import { Command } from "cmdk";
import { Check, ChevronDown } from "lucide-react";
import { useState } from "react";
import type { FieldControlProps } from "./field";
import type { SelectOption } from "./select";
import { cn } from "./cn";

export interface ComboboxProps extends Partial<FieldControlProps> {
  /** Accessible name of the control. */
  label: string;
  value: string;
  onValueChange: (value: string) => void;
  options: readonly SelectOption[];
  placeholder?: string;
  /** Placeholder of the search box. */
  searchPlaceholder: string;
  /** Said when nothing matches. */
  emptyText: string;
  disabled?: boolean;
  className?: string;
}

/** A select with a search box: type to filter, arrows to move, Enter to choose, Esc to close. */
export function Combobox({
  label,
  value,
  onValueChange,
  options,
  placeholder,
  searchPlaceholder,
  emptyText,
  disabled,
  className,
  id,
  ...aria
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.value === value);
  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger
        id={id}
        type="button"
        role="combobox"
        aria-expanded={open}
        aria-label={label}
        aria-describedby={aria["aria-describedby"]}
        aria-invalid={aria["aria-invalid"]}
        aria-required={aria["aria-required"]}
        disabled={disabled}
        className={cn(
          "inline-flex h-[46px] w-full cursor-pointer items-center justify-between gap-2 rounded-md border border-border bg-surface-2 px-3.5 text-start text-[15px] text-text transition-colors duration-[var(--duration)] hover:border-accent data-[state=open]:border-accent disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:border-border",
          className,
        )}
      >
        <span className={cn("truncate", current === undefined ? "text-muted" : "")}>
          {current?.label ?? placeholder}
        </span>
        <ChevronDown className="size-4 shrink-0 text-muted" aria-hidden="true" />
      </PopoverPrimitive.Trigger>
      <PopoverPrimitive.Portal>
        <PopoverPrimitive.Content
          sideOffset={6}
          align="start"
          className="z-50 w-[var(--radix-popover-trigger-width)] overflow-hidden rounded-md border border-border bg-surface shadow-pop animate-[tw-pop-in_var(--duration)_var(--ease)]"
        >
          <Command>
            <Command.Input
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="h-11 w-full border-b border-border bg-transparent px-3 text-sm text-text outline-none placeholder:text-muted/80"
            />
            <Command.List className="max-h-60 overflow-y-auto scroll-thin p-1">
              <Command.Empty className="px-3 py-4 text-center text-sm text-muted">
                {emptyText}
              </Command.Empty>
              {options.map((option) => (
                <Command.Item
                  key={option.value}
                  value={option.label}
                  onSelect={() => {
                    onValueChange(option.value);
                    setOpen(false);
                  }}
                  className="relative flex min-h-10 cursor-pointer select-none items-center rounded-sm py-2 pe-3 ps-8 text-sm transition-colors duration-[var(--duration)] data-[selected=true]:bg-surface-hover active:bg-accent-soft"
                >
                  {option.value === value ? (
                    <Check className="absolute start-2 size-4 text-accent" aria-hidden="true" />
                  ) : null}
                  {option.label}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </PopoverPrimitive.Content>
      </PopoverPrimitive.Portal>
    </PopoverPrimitive.Root>
  );
}
