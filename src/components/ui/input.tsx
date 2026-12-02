import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "./cn";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  /** Marks the field as wrong (red edge and `aria-invalid`). */
  invalid?: boolean;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, invalid = false, type = "text", ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      type={type}
      aria-invalid={invalid || undefined}
      className={cn(
        "h-[46px] w-full min-w-0 rounded-md border bg-surface-2 px-3.5 text-[15px] text-text placeholder:text-muted/80",
        "transition-colors duration-[var(--duration)] disabled:opacity-60",
        invalid
          ? "border-danger"
          : "border-border transition-colors duration-[var(--duration)] hover:border-accent",
        className,
      )}
      {...props}
    />
  );
});
