"use client";

import { Info } from "lucide-react";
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
  const rootRef = useRef<HTMLSpanElement>(null);
  const popId = useId();

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    const onPointer = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  return (
    // Mouse handlers only add hover; the button inside is the real control (focus, tap, Esc).
    // eslint-disable-next-line jsx-a11y/no-static-element-interactions
    <span
      ref={rootRef}
      className={cn("relative inline-flex", className)}
      onMouseEnter={() => {
        setOpen(true);
      }}
      onMouseLeave={() => {
        setOpen(false);
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
      }}
    >
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        aria-controls={open ? popId : undefined}
        onFocus={() => {
          setOpen(true);
        }}
        onClick={() => {
          setOpen(true);
        }}
        className={cn(
          "inline-flex size-5 items-center justify-center rounded-full text-muted outline-none",
          "transition-colors duration-[var(--duration)] hover:text-text active:scale-95",
          "focus-visible:ring-2 focus-visible:ring-ring",
        )}
      >
        <Info aria-hidden className="size-4" />
      </button>
      {open ? (
        <span
          id={popId}
          role="note"
          className={cn(
            "absolute left-0 top-full z-50 mt-1.5 flex w-64 max-w-[80vw] flex-col gap-1 rounded-sm border border-border",
            "bg-surface-2 px-3 py-2 text-xs font-normal text-text shadow-card",
            "animate-[tw-fade-in_var(--duration)_var(--ease)]",
          )}
        >
          <span>{help}</span>
          {example === undefined ? null : (
            <span className="text-muted">
              {exampleLabel}: <span className="font-mono text-text">{example}</span>
            </span>
          )}
        </span>
      ) : null}
    </span>
  );
}
