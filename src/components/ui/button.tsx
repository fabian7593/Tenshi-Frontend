import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2 } from "lucide-react";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "./cn";

export const buttonVariants = cva(
  // One line while the place is wide enough (`min-w-fit`: its neighbors do not squeeze it), and a second line rather than
  // a cut text or a page that scrolls sideways: a label with a date or the name of a company can be longer than a phone
  "inline-flex min-w-fit max-w-full items-center justify-center gap-2 py-1.5 text-center break-words no-underline rounded-md border font-semibold transition-[color,background-color,border-color,box-shadow,transform] duration-[var(--duration)] ease-ui disabled:opacity-50 aria-disabled:opacity-50 live:active:translate-y-px motion-reduce:live:active:translate-y-0 [&_svg]:size-[18px] [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "border-transparent bg-accent text-accent-contrast shadow-glow live:hover:bg-accent-hover live:hover:text-accent-contrast live:hover:shadow-[0_0_0_1px_var(--accent-hover),0_0_28px_color-mix(in_srgb,var(--accent-hover)_55%,transparent)] live:active:bg-accent-active live:active:text-accent-contrast",
        secondary:
          "border-border bg-surface text-text live:hover:border-accent live:hover:bg-surface-hover live:hover:text-text live:active:bg-surface-2",
        ghost:
          "border-transparent bg-transparent text-muted live:hover:bg-surface-hover live:hover:text-text live:active:bg-surface-2",
        danger:
          "border-transparent bg-danger text-danger-contrast live:hover:bg-danger-hover live:hover:text-danger-contrast live:active:brightness-90",
      },
      size: {
        sm: "min-h-9 px-3 text-[13px]",
        md: "min-h-11 px-4 text-sm",
        lg: "min-h-[46px] px-4 text-[15px]",
      },
    },
    defaultVariants: { variant: "secondary", size: "md" },
  },
);

export interface ButtonProps
  extends ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  /** Renders the child element (a link, for example) with the look of a button. */
  asChild?: boolean;
  /** Shows a spinner and blocks the button; the label stays so the width does not jump. */
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant, size, asChild = false, loading = false, disabled, children, ...props },
  ref,
) {
  const classes = cn(buttonVariants({ variant, size }), className);
  if (asChild) {
    return (
      <Slot className={classes} ref={ref} {...props}>
        {children}
      </Slot>
    );
  }
  return (
    <button
      ref={ref}
      type="button"
      className={classes}
      disabled={disabled === true || loading}
      aria-busy={loading || undefined}
      {...props}
    >
      {loading ? <Loader2 className="animate-spin" aria-hidden="true" /> : null}
      {children}
    </button>
  );
});
