"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type { ComponentPropsWithoutRef, ReactNode } from "react";
import { cn } from "./cn";

export interface TooltipProps {
  content: ReactNode;
  children: ReactNode;
  side?: ComponentPropsWithoutRef<typeof TooltipPrimitive.Content>["side"];
}

/** A short label on hover and keyboard focus. It brings its own provider, so it works anywhere. */
export function Tooltip({ content, children, side = "bottom" }: TooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={300} skipDelayDuration={200}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={6}
            collisionPadding={12}
            className={cn(
              "z-50 max-w-[min(20rem,calc(100vw-1.5rem))] [overflow-wrap:anywhere] rounded-sm border border-border bg-surface-2 px-2.5 py-1.5 text-xs font-medium text-text shadow-card",
              "animate-[tw-fade-in_var(--duration)_var(--ease)]",
              // It leaves at once, as the note of the (i): while it fades it would take the Escape of the window behind it
              "data-[state=closed]:animate-none",
            )}
          >
            {content}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
