import type { HTMLAttributes } from "react";
import { cn } from "./cn";

/** A placeholder shaped like the content that is loading. Hidden from screen readers (the page says "loading"). */
export function Skeleton({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "rounded-md bg-[linear-gradient(90deg,var(--surface-2)_25%,var(--border)_50%,var(--surface-2)_75%)] bg-[length:200%_100%] animate-[tw-shimmer_1.4s_linear_infinite]",
        className,
      )}
      {...props}
    />
  );
}
