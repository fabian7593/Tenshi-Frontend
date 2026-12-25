"use client";

import { Info } from "lucide-react";
import * as Popover from "@radix-ui/react-popover";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { cn } from "./cn";

export interface InfoTipProps {
  /** Accessible name of the button, for example "More about Code". */
  label: string;
  /** What the field means. */
  help: ReactNode;
  /** An example value; shown after `exampleLabel`. */
  example?: ReactNode;
  /** The word before the example ("Example"), already translated. */
  exampleLabel?: string;
  className?: string;
}

/**
 * An (i) button that opens a small note about a field: what it means and an example.
 * Opens on hover, keyboard focus and tap (touch has no hover); closes on Esc, on leaving and on an outside tap.
 */
export function InfoTip({
  label,
  help,
  example,
  exampleLabel = "Example",
  className,
}: InfoTipProps) {
  const [open, setOpen] = useState(false);
  const anchorRef = useRef<HTMLSpanElement>(null);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const popId = useId();

  const show = () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    setOpen(true);
  };
  // A short delay lets the pointer travel from the button to the note without closing it.
  const hideSoon = () => {
    if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    closeTimer.current = setTimeout(() => {
      setOpen(false);
    }, 120);
  };
  useEffect(
    () => () => {
      if (closeTimer.current !== null) clearTimeout(closeTimer.current);
    },
    [],
  );

  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Anchor asChild>
        {/* Mouse handlers only add hover; the button inside is the real control (focus, tap, Esc). */}
        {/* eslint-disable-next-line jsx-a11y/no-static-element-interactions */}
        <span
          ref={anchorRef}
          className={cn("relative inline-flex", className)}
          onMouseEnter={show}
          onMouseLeave={hideSoon}
          onBlur={(event) => {
            const next = event.relatedTarget as Node | null;
            if (
              !event.currentTarget.contains(next) &&
              !document.getElementById(popId)?.contains(next)
            )
              setOpen(false);
          }}
        >
          <button
            type="button"
            data-info-tip=""
            aria-label={label}
            aria-expanded={open}
            aria-controls={open ? popId : undefined}
            onFocus={show}
            onClick={show}
            className={cn(
              "inline-flex size-5 items-center justify-center rounded-full text-muted outline-none",
              // The drawing stays small; the finger gets the 24 px of a target (WCAG 2.5.8) without moving the label
              "relative after:absolute after:-inset-0.5 after:rounded-full after:content-['']",
              "transition-colors duration-[var(--duration)] hover:text-text active:scale-95",
              "focus-visible:ring-2 focus-visible:ring-ring",
            )}
          >
            <Info aria-hidden className="size-4" />
          </button>
        </span>
      </Popover.Anchor>
      <Popover.Portal>
        <Popover.Content
          id={popId}
          role="note"
          side="bottom"
          align="start"
          sideOffset={6}
          collisionPadding={12}
          avoidCollisions
          onOpenAutoFocus={(event) => {
            event.preventDefault();
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
          }}
          onInteractOutside={(event) => {
            if (anchorRef.current?.contains(event.target as Node)) event.preventDefault();
          }}
          onMouseEnter={show}
          onMouseLeave={hideSoon}
          className={cn(
            "z-[80] flex w-72 max-w-[calc(100vw-1.5rem)] flex-col gap-1 rounded-sm border border-border",
            // A long word wraps and a long text scrolls: the note never goes past the screen nor widens the page
            "max-h-[var(--radix-popover-content-available-height)] overflow-y-auto [overflow-wrap:anywhere]",
            "bg-surface-2 px-3 py-2 text-xs font-normal text-text shadow-card outline-none",
            "animate-[tw-fade-in_var(--duration)_var(--ease)]",
            // It leaves at once: a note that is still fading away would take the Escape that is for the window behind it
            "data-[state=closed]:animate-none",
          )}
        >
          <span>{help}</span>
          {example === undefined ? null : (
            <span className="text-muted">
              {exampleLabel}: <span className="font-mono text-text">{example}</span>
            </span>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
