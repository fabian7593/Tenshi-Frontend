import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "./cn";
import { Tooltip } from "./tooltip";

export interface IconButtonProps extends Omit<
  ButtonHTMLAttributes<HTMLButtonElement>,
  "aria-label"
> {
  /** Accessible name (required: an icon has no text). It is also the tooltip. */
  label: string;
  variant?: "default" | "filled" | "ghost";
  /** Set to false where a tooltip would be noise (inside a menu that names it already). */
  tooltip?: boolean;
}

const looks = {
  default:
    "border-border bg-surface text-muted live:hover:border-accent live:hover:bg-surface-hover live:hover:text-text live:active:bg-surface-2",
  filled:
    "border-border bg-surface-2 text-text live:hover:border-accent live:hover:bg-surface-hover live:active:bg-surface",
  ghost:
    "border-transparent bg-transparent text-muted live:hover:bg-surface-hover live:hover:text-text live:active:bg-surface-2",
} as const;

/** Square 44 px button with an icon and a required accessible name. */
export const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(function IconButton(
  { label, variant = "default", tooltip = true, className, children, ...props },
  ref,
) {
  const button = (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      className={cn(
        "inline-grid size-11 shrink-0 place-items-center rounded-md border transition-[color,background-color,border-color,transform] duration-[var(--duration)] disabled:opacity-50 live:active:translate-y-px motion-reduce:live:active:translate-y-0 [&_svg]:size-5",
        looks[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
  return tooltip ? <Tooltip content={label}>{button}</Tooltip> : button;
});
