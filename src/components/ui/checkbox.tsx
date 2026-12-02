import { forwardRef, useId, type InputHTMLAttributes, type ReactNode } from "react";
import { cn } from "./cn";

export interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  /** Visible text next to the box. Without it, give `aria-label`. */
  label?: ReactNode;
  hint?: ReactNode;
}

/** A native checkbox (the browser handles keyboard and screen readers) with the look of the system. */
export const Checkbox = forwardRef<HTMLInputElement, CheckboxProps>(function Checkbox(
  { label, hint, className, id, ...props },
  ref,
) {
  const generated = useId();
  const inputId = id ?? generated;
  const input = (
    <input
      ref={ref}
      id={inputId}
      type="checkbox"
      className={cn(
        "size-5 shrink-0 cursor-pointer rounded-sm border-border accent-[var(--accent)] disabled:cursor-not-allowed transition-shadow duration-[var(--duration)] hover:accent-[var(--accent-hover)] hover:shadow-[0_0_0_4px_var(--accent-soft)] disabled:opacity-50 disabled:hover:shadow-none",
        className,
      )}
      {...props}
    />
  );
  if (label === undefined) return input;
  return (
    <div className="flex min-h-11 items-start gap-3 py-2.5">
      {input}
      <label htmlFor={inputId} className="flex cursor-pointer flex-col text-sm">
        <span className="font-medium">{label}</span>
        {hint === undefined ? null : <span className="text-[13px] text-muted">{hint}</span>}
      </label>
    </div>
  );
});
