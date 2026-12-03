"use client";

import { X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { InlineAlert, type InlineAlertProps } from "./inline-alert";
import { cn } from "./cn";

export interface BannerProps {
  tone?: InlineAlertProps["tone"];
  children: ReactNode;
  /** Name of the close button. Without it the banner cannot be closed. */
  closeLabel?: string;
  onClose?: () => void;
  className?: string;
}

/** A wide notice at the top of a page. With `closeLabel` the person can dismiss it. */
export function Banner({ tone = "info", children, closeLabel, onClose, className }: BannerProps) {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <div className={cn("relative", className)}>
      <InlineAlert tone={tone} className={closeLabel === undefined ? "" : "pe-12"}>
        {children}
      </InlineAlert>
      {closeLabel === undefined ? null : (
        <button
          type="button"
          aria-label={closeLabel}
          onClick={() => {
            setOpen(false);
            onClose?.();
          }}
          className="absolute end-2 top-2 flex size-8 cursor-pointer items-center justify-center rounded-sm text-muted transition-colors duration-[var(--duration)] hover:bg-surface-hover hover:text-text active:bg-surface-2"
        >
          <X className="size-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
