import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "./cn";

const badgeVariants = cva(
  "inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-xs font-semibold",
  {
    variants: {
      tone: {
        neutral: "bg-surface-2 text-muted",
        accent: "bg-accent-soft text-accent",
        pink: "bg-accent-2-soft text-accent-2",
        violet: "bg-violet-soft text-violet",
        // A touch of the text color keeps the green readable on the grey of a card too (WCAG AA, 4.5)
        success: "bg-success/8 text-[color-mix(in_srgb,var(--success)_85%,var(--text))]",
        warning: "bg-warning/10 text-text",
        danger: "bg-danger/8 text-danger",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

export interface BadgeProps
  extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
