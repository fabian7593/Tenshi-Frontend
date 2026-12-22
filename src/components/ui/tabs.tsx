"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import type { ReactNode } from "react";
import { cn } from "./cn";
import { HScroll } from "./h-scroll";

export interface TabItem {
  value: string;
  label: string;
  /** The language of the label when it is not the one of the page (the names of the languages). */
  lang?: string;
  /** A short state beside the label ("not translated"), in a lighter text. */
  note?: string;
  content: ReactNode;
  disabled?: boolean;
}

export interface TabsProps {
  /** Accessible name of the tab list. */
  label: string;
  items: readonly TabItem[];
  defaultValue?: string;
  value?: string;
  onValueChange?: (value: string) => void;
  className?: string;
}

/** Tabs that switch content on the same page (use `TabNav` to move between routes). Arrow keys move between tabs. */
export function Tabs({ label, items, defaultValue, value, onValueChange, className }: TabsProps) {
  return (
    <TabsPrimitive.Root
      value={value}
      defaultValue={value === undefined ? (defaultValue ?? items[0]?.value) : undefined}
      onValueChange={onValueChange}
      className={cn("flex min-w-0 flex-col gap-4", className)}
    >
      <HScroll label={label} className="-mx-1 px-1">
        <TabsPrimitive.List
          aria-label={label}
          className="flex w-max min-w-full gap-1 border-b border-border"
        >
          {items.map((item) => (
            <TabsPrimitive.Trigger
              key={item.value}
              value={item.value}
              disabled={item.disabled}
              className="-mb-px flex min-h-11 cursor-pointer items-center whitespace-nowrap rounded-t-md border-b-2 border-transparent px-3.5 text-sm font-medium text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent focus-visible:-outline-offset-2 data-[state=active]:border-accent data-[state=active]:bg-accent-soft data-[state=active]:text-text"
            >
              <span lang={item.lang}>{item.label}</span>
              {item.note === undefined ? null : (
                // the space is a text node, so every reader names the tab "English (original text)"
                <>
                  {" "}
                  <span className="ms-1.5 text-xs font-normal text-muted">{`(${item.note})`}</span>
                </>
              )}
            </TabsPrimitive.Trigger>
          ))}
        </TabsPrimitive.List>
      </HScroll>
      {items.map((item) => (
        <TabsPrimitive.Content key={item.value} value={item.value} className="min-w-0">
          {item.content}
        </TabsPrimitive.Content>
      ))}
    </TabsPrimitive.Root>
  );
}
