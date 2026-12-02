"use client";

import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import { cn } from "./cn";

const sides = {
  left: "inset-y-0 start-0 w-[min(20rem,88vw)] border-e animate-[tw-slide-in-left_var(--duration-slow)_var(--ease)]",
  right:
    "inset-y-0 end-0 w-[min(24rem,92vw)] border-s animate-[tw-slide-in-right_var(--duration-slow)_var(--ease)]",
  bottom:
    "inset-x-0 bottom-0 max-h-[85dvh] rounded-t-xl border-t animate-[tw-slide-in-bottom_var(--duration-slow)_var(--ease)]",
} as const;

export interface SheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  side?: keyof typeof sides;
  title: string;
  description?: string;
  /** Keeps the title for screen readers only (a menu does not need a visible heading). */
  hideTitle?: boolean;
  children: ReactNode;
}

/** A panel that slides from an edge: the menu drawer, the "More" sheet, side panels. */
export function Sheet({
  open,
  onOpenChange,
  side = "right",
  title,
  description,
  hideTitle = false,
  children,
}: SheetProps) {
  const t = useTranslations("ui");
  return (
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-overlay animate-[tw-fade-in_var(--duration)_var(--ease)]" />
        <DialogPrimitive.Content
          {...(description === undefined ? { "aria-describedby": undefined } : {})}
          className={cn(
            "fixed z-50 vscroll flex flex-col gap-4 border-border bg-surface p-4 shadow-pop",
            sides[side],
          )}
        >
          <div className={cn("flex items-start justify-between gap-3", hideTitle && "sr-only")}>
            <div className="flex flex-col gap-1">
              <DialogPrimitive.Title className="font-display text-base font-semibold">
                {title}
              </DialogPrimitive.Title>
              {description === undefined ? null : (
                <DialogPrimitive.Description className="text-sm text-muted">
                  {description}
                </DialogPrimitive.Description>
              )}
            </div>
          </div>
          {children}
          <DialogPrimitive.Close
            aria-label={t("close")}
            className="absolute end-3 top-3 grid size-10 place-items-center rounded-md text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2"
          >
            <X className="size-4" aria-hidden="true" />
          </DialogPrimitive.Close>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}
