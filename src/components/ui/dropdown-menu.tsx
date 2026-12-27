"use client";

import * as MenuPrimitive from "@radix-ui/react-dropdown-menu";
import { Check, ChevronDown, ChevronRight, Circle } from "lucide-react";
import { useId, useState, type ComponentPropsWithoutRef, type ReactNode } from "react";
import { cn } from "./cn";

export const DropdownMenu = MenuPrimitive.Root;
export const DropdownMenuTrigger = MenuPrimitive.Trigger;
export const DropdownMenuRadioGroup = MenuPrimitive.RadioGroup;
export const DropdownMenuGroup = MenuPrimitive.Group;
export const DropdownMenuSub = MenuPrimitive.Sub;

export function DropdownMenuContent({
  className,
  sideOffset = 8,
  align = "end",
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.Content>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.Content
        sideOffset={sideOffset}
        align={align}
        className={cn(
          "z-50 min-w-56 overflow-x-hidden overflow-y-auto rounded-md border border-border bg-surface p-1 text-text shadow-pop",
          // A menu longer than the screen of the phone scrolls inside
          "max-h-[var(--radix-dropdown-menu-content-available-height)]",
          "animate-[tw-pop-in_var(--duration)_var(--ease)]",
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}

const itemClasses =
  "relative flex min-h-10 cursor-pointer select-none items-center gap-2.5 rounded-sm px-2.5 py-2 text-sm outline-none transition-colors duration-[var(--duration)] data-[highlighted]:bg-surface-hover data-[highlighted]:text-text active:bg-accent-soft data-[disabled]:cursor-not-allowed data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0 [&_svg]:text-muted";

/**
 * An item that opens more items under it, inside the menu (the theme, the language). Use it instead of a submenu: at its side, a
 * submenu leaves the screen of a phone, or covers another item right where the finger is.
 */
export function DropdownMenuChoices({
  label,
  current,
  className,
  children,
  ...props
}: Omit<ComponentPropsWithoutRef<typeof MenuPrimitive.Item>, "onSelect"> & {
  /** What the item says, with its icon. */
  label: ReactNode;
  /** What is chosen now. */
  current?: string;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  return (
    <>
      <MenuPrimitive.Item
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        className={cn(itemClasses, className)}
        onSelect={(event) => {
          // The menu stays open: the choices are in it
          event.preventDefault();
          setOpen(!open);
        }}
        {...props}
      >
        {label}
        <span className="ms-auto ps-3 text-[13px] text-muted">{current}</span>
        <ChevronDown
          aria-hidden="true"
          className={cn("transition-transform duration-[var(--duration)]", open && "rotate-180")}
        />
      </MenuPrimitive.Item>
      {open ? (
        <div id={id} className="ps-6">
          {children}
        </div>
      ) : null}
    </>
  );
}

/** The item that opens a submenu: the arrow points to it (and turns around in right-to-left languages). */
export function DropdownMenuSubTrigger({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.SubTrigger>) {
  return (
    <MenuPrimitive.SubTrigger
      className={cn(itemClasses, "data-[state=open]:bg-surface-hover", className)}
      {...props}
    >
      {children}
      <ChevronRight className="ms-auto rtl:rotate-180" aria-hidden="true" />
    </MenuPrimitive.SubTrigger>
  );
}

export function DropdownMenuSubContent({
  className,
  sideOffset = 6,
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.SubContent>) {
  return (
    <MenuPrimitive.Portal>
      <MenuPrimitive.SubContent
        sideOffset={sideOffset}
        className={cn(
          "z-50 min-w-44 overflow-hidden rounded-md border border-border bg-surface p-1 text-text shadow-pop",
          "animate-[tw-pop-in_var(--duration)_var(--ease)]",
          className,
        )}
        {...props}
      />
    </MenuPrimitive.Portal>
  );
}

export function DropdownMenuItem({
  className,
  danger = false,
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.Item> & { danger?: boolean }) {
  return (
    <MenuPrimitive.Item
      className={cn(itemClasses, danger && "text-danger [&_svg]:text-danger", className)}
      {...props}
    />
  );
}

export function DropdownMenuRadioItem({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.RadioItem>) {
  return (
    <MenuPrimitive.RadioItem className={cn(itemClasses, "ps-8", className)} {...props}>
      <span className="absolute start-2 grid size-4 place-items-center">
        <MenuPrimitive.ItemIndicator>
          <Circle className="size-2 fill-accent text-accent" aria-hidden="true" />
        </MenuPrimitive.ItemIndicator>
      </span>
      {children}
    </MenuPrimitive.RadioItem>
  );
}

export function DropdownMenuCheckboxItem({
  className,
  children,
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.CheckboxItem>) {
  return (
    <MenuPrimitive.CheckboxItem className={cn(itemClasses, "ps-8", className)} {...props}>
      <span className="absolute start-2 grid size-4 place-items-center">
        <MenuPrimitive.ItemIndicator>
          <Check className="size-4 text-accent" aria-hidden="true" />
        </MenuPrimitive.ItemIndicator>
      </span>
      {children}
    </MenuPrimitive.CheckboxItem>
  );
}

export function DropdownMenuLabel({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.Label>) {
  return (
    <MenuPrimitive.Label
      className={cn(
        "px-2.5 py-2 text-xs font-semibold uppercase tracking-wider text-muted",
        className,
      )}
      {...props}
    />
  );
}

export function DropdownMenuSeparator({
  className,
  ...props
}: ComponentPropsWithoutRef<typeof MenuPrimitive.Separator>) {
  return (
    <MenuPrimitive.Separator className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />
  );
}
