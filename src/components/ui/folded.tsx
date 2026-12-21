"use client";

import { ChevronRight } from "lucide-react";
import { useState, type ReactNode } from "react";

/**
 * A part of a form almost nobody needs, folded under one line with an arrow. `open` opens it (a problem inside has to be
 * seen) and it stays open while a person writes; they open and close it as any `details`.
 */
export function Folded({
  title,
  open = false,
  children,
}: {
  title: string;
  open?: boolean;
  children: ReactNode;
}) {
  // Once open it is not folded again under the hands of who writes (the reason to open may go away while they type)
  const [kept, setKept] = useState(open);
  if (open && !kept) setKept(true);
  return (
    <details className="group/folded text-sm" open={kept ? true : undefined}>
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-1.5 rounded-md text-muted transition-colors duration-[var(--duration)] hover:text-text [&::-webkit-details-marker]:hidden">
        <ChevronRight
          className="size-4 shrink-0 transition-transform duration-[var(--duration)] group-open/folded:rotate-90 rtl:-scale-x-100"
          aria-hidden="true"
        />
        {title}
      </summary>
      <div className="flex flex-col gap-3 pt-1">{children}</div>
    </details>
  );
}
