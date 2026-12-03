import type { ReactNode } from "react";
import { cn } from "./cn";

export interface DescriptionItem {
  label: string;
  value: ReactNode;
}

export interface DescriptionListProps {
  items: readonly DescriptionItem[];
  className?: string;
}

/** Label → value pairs (`dl`): stacked on a phone, two columns from `sm`. */
export function DescriptionList({ items, className }: DescriptionListProps) {
  return (
    <dl className={cn("m-0 divide-y divide-border", className)}>
      {items.map((item) => (
        <div
          key={item.label}
          className="grid gap-1 py-3 sm:grid-cols-[minmax(0,12rem)_1fr] sm:gap-4"
        >
          <dt className="text-[13px] font-medium text-muted">{item.label}</dt>
          <dd className="m-0 min-w-0 break-words text-sm">{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}
