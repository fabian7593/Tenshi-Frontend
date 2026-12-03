"use client";

import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "./cn";

export interface AccordionItem {
  value: string;
  title: string;
  content: ReactNode;
  disabled?: boolean;
}

export interface AccordionProps {
  items: readonly AccordionItem[];
  /** `single` keeps one panel open; `multiple` lets several stay open. */
  mode?: "single" | "multiple";
  defaultOpen?: readonly string[];
  className?: string;
}

/** Sections that open and close. Enter or Space toggles; arrow keys move between headers. */
export function Accordion({ items, mode = "single", defaultOpen = [], className }: AccordionProps) {
  const children = items.map((item) => (
    <AccordionPrimitive.Item
      key={item.value}
      value={item.value}
      disabled={item.disabled}
      className="border-b border-border last:border-b-0"
    >
      <AccordionPrimitive.Header className="m-0">
        <AccordionPrimitive.Trigger className="group flex min-h-12 w-full cursor-pointer items-center justify-between gap-3 px-4 py-3 text-start text-sm font-semibold transition-colors duration-[var(--duration)] hover:bg-surface-hover active:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50 disabled:hover:bg-transparent">
          {item.title}
          <ChevronDown
            className="size-4 shrink-0 text-muted transition-transform duration-[var(--duration)] group-data-[state=open]:rotate-180"
            aria-hidden="true"
          />
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      <AccordionPrimitive.Content className="px-4 pb-4 text-sm text-muted">
        {item.content}
      </AccordionPrimitive.Content>
    </AccordionPrimitive.Item>
  ));
  const frame = cn("overflow-hidden rounded-md border border-border bg-surface", className);
  return mode === "multiple" ? (
    <AccordionPrimitive.Root type="multiple" defaultValue={[...defaultOpen]} className={frame}>
      {children}
    </AccordionPrimitive.Root>
  ) : (
    <AccordionPrimitive.Root
      type="single"
      collapsible
      defaultValue={defaultOpen[0]}
      className={frame}
    >
      {children}
    </AccordionPrimitive.Root>
  );
}
