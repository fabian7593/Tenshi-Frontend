import { Check } from "lucide-react";
import { cn } from "./cn";

export interface StepperProps {
  steps: readonly { id: string; label: string }[];
  /** Index of the step the person is on. */
  current: number;
  /** Accessible name of the list. */
  label: string;
  className?: string;
}

/** The steps of a long flow (for example setting up 2FA): done, current and next. */
export function Stepper({ steps, current, label, className }: StepperProps) {
  return (
    <ol aria-label={label} className={cn("m-0 flex list-none items-center gap-2 p-0", className)}>
      {steps.map((step, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={step.id}
            aria-current={active ? "step" : undefined}
            className={cn("flex min-w-0 items-center gap-2", index < steps.length - 1 && "flex-1")}
          >
            <span
              aria-hidden="true"
              className={cn(
                "grid size-8 shrink-0 place-items-center rounded-full border text-[13px] font-semibold",
                done && "border-accent bg-accent text-accent-contrast",
                active && "border-accent text-accent shadow-glow",
                !done && !active && "border-border text-muted",
              )}
            >
              {done ? <Check className="size-4" /> : index + 1}
            </span>
            <span
              className={cn(
                "truncate text-[13px] font-medium",
                active ? "text-text" : "text-muted",
                "max-sm:sr-only",
                active && "max-sm:not-sr-only max-sm:truncate",
              )}
            >
              {step.label}
            </span>
            {index < steps.length - 1 ? (
              <span
                aria-hidden="true"
                className={cn("h-px flex-1 bg-border", done && "bg-accent")}
              />
            ) : null}
          </li>
        );
      })}
    </ol>
  );
}
