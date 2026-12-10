"use client";

import { useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { cn } from "@/components/ui";

/**
 * The parts of the charts that react to the pointer: a tooltip with the exact value that opens with the mouse, with
 * the keyboard focus (Tab, then the arrows) and with a tap on a phone, and closes with Esc or when the focus leaves.
 * They get the texts already formatted (month names, currency) so the number is the same as the card's and the table's.
 */

/** What a bar or a row says: a title and its exact values, one per line. */
export interface ChartTipText {
  title: string;
  lines: readonly string[];
}

/** The small box of the tooltip. It repeats what the `aria-label` of the target says, so it is hidden from readers. */
function TipBox({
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
function useRoving(count: number, vertical: boolean) {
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

export interface MonthBarsMonth {
  key: string;
  /** The short name under the bars ("Mar"). */
  label: string;
  /** What a reader of the screen hears: the month and every value. */
  aria: string;
  tip: ChartTipText;
  created: number;
  ended: number;
}

const WIDTH = 720;
const HEIGHT = 200;
const BASE = HEIGHT - 24;

/** The last months as pairs of bars; each month is one target (a wide column, easy to hit with a finger). */
export function MonthBars({ alt, months }: { alt: string; months: readonly MonthBarsMonth[] }) {
  const { refs, active, setActive, roving, setRoving, move } = useRoving(months.length, false);
  const max = Math.max(1, ...months.flatMap((month) => [month.created, month.ended]));
  const slot = WIDTH / Math.max(1, months.length);
  const bar = Math.min(18, slot / 2 - 3);
  const y = (value: number) => BASE - (value / max) * (HEIGHT - 40);
  const shown = active === null ? null : (months[active] ?? null);
  const centre = active === null ? 0 : active * slot + slot / 2;
  return (
    <div className="relative">
      <svg
        viewBox={`0 0 ${String(WIDTH)} ${String(HEIGHT)}`}
        role="group"
        aria-label={alt}
        className="h-auto w-full"
      >
        <line x1="0" x2={WIDTH} y1={BASE} y2={BASE} className="stroke-border" />
        {months.map((month, index) => {
          const x = index * slot + slot / 2;
          const on = active === index;
          return (
            <g
              key={month.key}
              ref={(node) => {
                refs.current[index] = node;
              }}
              role="img"
              aria-label={month.aria}
              tabIndex={roving === index ? 0 : -1}
              data-testid="chart-month"
              className="outline-none"
              onMouseEnter={() => {
                setActive(index);
              }}
              onMouseLeave={() => {
                setActive(null);
              }}
              onFocus={() => {
                setRoving(index);
                setActive(index);
              }}
              onBlur={() => {
                setActive(null);
              }}
              onClick={() => {
                setActive(index);
              }}
              onKeyDown={(event) => {
                move(event, index);
              }}
            >
              <rect
                x={index * slot + 1}
                y="2"
                width={slot - 2}
                height={BASE - 2}
                rx="4"
                className={on ? "fill-accent-soft stroke-accent" : "fill-transparent"}
              />
              <rect
                x={x - bar - 1}
                y={y(month.created)}
                width={bar}
                height={BASE - y(month.created)}
                rx="2"
                className="fill-accent"
              />
              <rect
                x={x + 1}
                y={y(month.ended)}
                width={bar}
                height={BASE - y(month.ended)}
                rx="2"
                className="fill-danger"
              />
              <text x={x} y={HEIGHT - 6} textAnchor="middle" fontSize="11" className="fill-muted">
                {month.label}
              </text>
            </g>
          );
        })}
      </svg>
      {shown === null ? null : (
        <TipBox
          text={shown.tip}
          className="top-0 -translate-x-1/2"
          style={{
            // The centre of the column, kept inside the card so it fits at 390 px
            left: `clamp(5.5rem, ${String((centre / WIDTH) * 100)}%, calc(100% - 5.5rem))`,
          }}
        />
      )}
    </div>
  );
}

export interface BarRow {
  key: string;
  label: string;
  value: number;
  /** The number beside the bar, formatted. */
  valueText: string;
  aria: string;
  tip: ChartTipText;
  testId?: string;
}

/** Horizontal bars, one row each: its length is a share of the largest value. Each row is a target of the tooltip. */
export function BarRows({
  rows,
  tone,
  labelWidth,
}: {
  rows: readonly BarRow[];
  tone: string;
  /** The width of the name column (a Tailwind grid size such as `11rem`). */
  labelWidth: string;
}) {
  const { refs, active, setActive, roving, setRoving, move } = useRoving(rows.length, true);
  const max = Math.max(0, ...rows.map((row) => row.value));
  return (
    <div className="grid gap-1">
      {rows.map((row, index) => (
        // Each row is a read-only picture of one value that the tooltip describes; it is focusable on purpose
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
        <div
          key={row.key}
          ref={(node) => {
            refs.current[index] = node;
          }}
          role="img"
          aria-label={row.aria}
          tabIndex={roving === index ? 0 : -1}
          data-testid="chart-row"
          style={{ gridTemplateColumns: `minmax(0,${labelWidth}) 1fr 2.5rem` }}
          className={cn(
            "relative grid items-center gap-3 rounded-sm px-1 py-1 text-sm outline-none",
            "focus-visible:ring-2 focus-visible:ring-ring",
            active === index && "bg-surface-hover",
          )}
          onMouseEnter={() => {
            setActive(index);
          }}
          onMouseLeave={() => {
            setActive(null);
          }}
          onFocus={() => {
            setRoving(index);
            setActive(index);
          }}
          onBlur={() => {
            setActive(null);
          }}
          onClick={() => {
            setActive(index);
          }}
          onKeyDown={(event) => {
            move(event, index);
          }}
        >
          <span aria-hidden="true" className="leading-tight [overflow-wrap:anywhere]">
            {row.label}
          </span>
          <span aria-hidden="true" className="block h-3 w-full rounded-full bg-border">
            <span
              className={`block h-3 rounded-full ${tone}`}
              style={{
                width: `${String(max <= 0 ? 0 : Math.max(row.value > 0 ? 3 : 0, (row.value / max) * 100))}%`,
              }}
            />
          </span>
          <span
            aria-hidden="true"
            className="text-right font-semibold tabular-nums"
            data-testid={row.testId}
          >
            {row.valueText}
          </span>
          {active === index ? <TipBox text={row.tip} className="end-0 top-full mt-1" /> : null}
        </div>
      ))}
    </div>
  );
}
