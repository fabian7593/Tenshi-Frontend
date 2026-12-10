"use client";

import { Check, Copy } from "lucide-react";
import { cn } from "./cn";
import { IconButton } from "./icon-button";
import { useCopy } from "./use-copy";

/** A small button that copies a value shown next to it (a cell of a table). */
export function CopyButton({
  value,
  label,
  copiedLabel,
  className,
}: {
  value: string;
  /** Accessible name: it says WHAT it copies, because a page may have several. */
  label: string;
  /** Announced after copying. */
  copiedLabel: string;
  className?: string;
}) {
  const { copied, copy } = useCopy(value);
  const Icon = copied ? Check : Copy;
  return (
    <>
      <IconButton variant="ghost" label={label} onClick={copy} className={className}>
        <Icon className={cn(copied && "text-success")} aria-hidden="true" />
      </IconButton>
      <span role="status" className="sr-only">
        {copied ? copiedLabel : ""}
      </span>
    </>
  );
}
