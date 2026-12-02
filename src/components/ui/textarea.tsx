import { forwardRef, type TextareaHTMLAttributes } from "react";
import { cn } from "./cn";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, invalid = false, rows = 4, ...props },
  ref,
) {
  return (
    <textarea
      ref={ref}
      rows={rows}
      aria-invalid={invalid || undefined}
      className={cn(
        "w-full min-w-0 rounded-md border bg-surface-2 px-3.5 py-3 text-[15px] text-text placeholder:text-muted/80",
        invalid
          ? "border-danger"
          : "border-border transition-colors duration-[var(--duration)] hover:border-accent",
        className,
      )}
      {...props}
    />
  );
});
