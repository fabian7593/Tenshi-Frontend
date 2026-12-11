import type { ReactNode } from "react";
import { cn } from "@/components/ui";

/**
 * How many plans go in a row, by how many there are: none is left alone in the last one. Three at most (a card needs its
 * width), and two by two when there are four. The width that counts is the one of the place, not of the screen: the same
 * cards are in the public page and beside the menu.
 */
export function planColumns(count: number): string {
  const inTwo = count % 2 === 0;
  const inThree = count > 2 && count % 3 !== 1;
  // Seven: no way avoids it
  if (!inTwo && !inThree && count > 1) return "@2xl:grid-cols-2 @4xl:grid-cols-3";
  return cn(inTwo && "@2xl:grid-cols-2", inThree && "@4xl:grid-cols-3");
}

/** The cards of the plans, in the price page and where the plan of the subscription is chosen. */
export function PlanGrid({ count, children }: { count: number; children: ReactNode }) {
  return (
    <div className="@container">
      <div className={cn("grid gap-5", planColumns(count))} data-testid="plan-grid">
        {children}
      </div>
    </div>
  );
}
