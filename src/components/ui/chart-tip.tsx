"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { cn } from "./cn";

/**
 * What every chart of the app shares: the tooltip with the exact value, and how the keyboard moves among its points.
 */

/** What a bar or a row says: a title and its exact values, one per line. */
export interface ChartTipText {
  title: string;
  lines: readonly string[];
}

/** The small box of the tooltip. It repeats what the `aria-label` of the target says, so it is hidden from readers. */
export function TipBox({
  text,
  className,
  style,
}: {
  text: ChartTipText;
  className?: string;
  style?: CSSProperties;
}) {
  return (
    <div
      aria-hidden="true"
      data-testid="chart-tip"
      style={style}
      className={cn(
        "pointer-events-none absolute z-10 flex w-44 max-w-full flex-col gap-0.5 rounded-sm border border-border bg-surface-2 px-3 py-2 text-xs text-text shadow-card",
        className,
      )}
    >
      <span className="font-semibold">{text.title}</span>
      {text.lines.map((line) => (
        <span key={line} className="tabular-nums text-muted">
          {line}
        </span>
      ))}
    </div>
  );
}

/** Left and Right (or Up and Down) move among the targets; Home and End go to the first and the last; Esc closes. */
export function useRoving(count: number, vertical: boolean) {
  const refs = useRef<(Element | null)[]>([]);
  const [active, setActive] = useState<number | null>(null);
  const [roving, setRoving] = useState(0);
  const move = (event: KeyboardEvent, index: number) => {
    if (event.key === "Escape") {
      setActive(null);
      return;
    }
    const prev = vertical ? "ArrowUp" : "ArrowLeft";
    const next = vertical ? "ArrowDown" : "ArrowRight";
    let target = index;
    if (event.key === prev) target = Math.max(0, index - 1);
    else if (event.key === next) target = Math.min(count - 1, index + 1);
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = count - 1;
    else return;
    event.preventDefault();
    setRoving(target);
    (refs.current[target] as SVGElement | HTMLElement | null)?.focus();
  };
  return { refs, active, setActive, roving, setRoving, move };
}
