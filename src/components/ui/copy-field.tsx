"use client";

import { Check, Copy } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FieldControlProps } from "./field";
import { cn } from "./cn";

export interface CopyFieldProps extends Partial<FieldControlProps> {
  value: string;
  /** Name of the copy button ("Copy"). */
  copyLabel: string;
  /** Said after copying ("Copied"). It is announced and shown for two seconds. */
  copiedLabel: string;
  className?: string;
}

/** A read-only value with a button that copies it. */
export function CopyField({
  value,
  copyLabel,
  copiedLabel,
  className,
  id,
  ...aria
}: CopyFieldProps) {
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(
    () => () => {
      clearTimeout(timer.current);
    },
    [],
  );
  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      return;
    }
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      setCopied(false);
    }, 2000);
  }
  const Icon = copied ? Check : Copy;
  return (
    <div className={cn("flex items-stretch gap-2", className)}>
      <input
        id={id}
        readOnly
        value={value}
        aria-describedby={aria["aria-describedby"]}
        aria-invalid={aria["aria-invalid"]}
        className="h-[46px] w-full min-w-0 rounded-md border border-border bg-surface-2 px-3.5 font-mono text-sm text-text transition-colors duration-[var(--duration)] hover:border-accent"
      />
      <button
        type="button"
        onClick={() => void copy()}
        className="inline-flex h-[46px] shrink-0 cursor-pointer items-center gap-2 rounded-md border border-border bg-surface-2 px-3.5 text-sm font-medium transition-colors duration-[var(--duration)] hover:border-accent hover:bg-surface-hover active:bg-accent-soft"
      >
        <Icon className={cn("size-4", copied ? "text-success" : "")} aria-hidden="true" />
        {copied ? copiedLabel : copyLabel}
      </button>
      <span role="status" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
    </div>
  );
}
