"use client";

import { useTranslations } from "next-intl";
import { TipBox, cn, useRoving } from "@/components/ui";
import { niceScale, planOf, timeSeriesOf, type ChartSeries } from "../chart-rules";
import type { ReportResult } from "../rules";
import { useReportTexts } from "../use-report-texts";
import { useWidth } from "./use-width";

const HEIGHT = 232;
const TOP = 10;
const BOTTOM = 24;
/** About the width of a letter of the axis (11 px); one of Chinese or Japanese takes twice. */
const widthOf = (text: string): number =>
  Array.from(text).reduce((sum, letter) => sum + (letter > "ᄀ" ? 11.5 : 6.2), 0);

/** A line has its own color; one alone has the color of the company. */
const colorOf = (index: number, count: number): string =>
  count === 1 ? "var(--accent)" : `var(--chart-${String(index + 1)})`;

/** The pieces of a line: a date without a value cuts it. */
function piecesOf(values: readonly (number | null)[]): number[][] {
  const pieces: number[][] = [[]];
  values.forEach((value, index) => {
    if (value === null) pieces.push([]);
    else pieces[pieces.length - 1]?.push(index);
  });
  return pieces.filter((piece) => piece.length > 0);
}

function Legend({ series }: { series: readonly ChartSeries[] }) {
  return (
    <ul className="m-0 mb-2 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-[13px]">
      {series.map((line, index) => (
        <li key={line.name} className="inline-flex min-w-0 items-center gap-1.5">
          <span
            aria-hidden="true"
            className="h-0.5 w-4 shrink-0 rounded-full"
            style={{ background: colorOf(index, series.length) }}
          />
          <span className="[overflow-wrap:anywhere]">{line.name}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * Along the time: a line per group (or columns, for one alone). Each date is one target for the mouse, a finger or the
 * arrows of the keyboard, and says the value of every line there.
 */
export function FigureTime({ result, alt }: { result: ReportResult; alt: string }) {
  const t = useTranslations("reports");
  const texts = useReportTexts();
  const { ref, width } = useWidth(560);
  const { dates, series, left } = timeSeriesOf(result, (row, index) =>
    texts.valueText(result, row, index),
  );
  const { refs, active, setActive, roving, setRoving, move } = useRoving(dates.length, false);
  const plan = planOf(result);
  const measure = result.columns[plan.measure];
  const currency = plan.currencies[0] ?? null;
  const values = series.flatMap((line) => line.values.filter((value) => value !== null));
  const { top, ticks } = niceScale(
    Math.max(0, ...values),
    measure?.type !== "money" && values.every(Number.isInteger),
  );
  const axis = texts.axisText(top, measure?.type === "money" ? currency : null);
  const start = Math.max(...ticks.map((tick) => widthOf(axis(tick)))) + 10;
  const slot = Math.max(1, (width - start - 6) / Math.max(1, dates.length));
  const x = (index: number) => start + slot * (index + 0.5);
  const y = (value: number) =>
    HEIGHT - BOTTOM - (Math.max(0, value) / top) * (HEIGHT - TOP - BOTTOM);
  const labels = dates.map((date) => texts.dayText(date));
  const every = Math.max(1, Math.ceil((Math.max(...labels.map(widthOf), 1) + 14) / slot));
  // One date alone has no line: a dot in the air says nothing, a column does
  const bars = result.chart === "bar" || (dates.length === 1 && series.length === 1);
  const thick = Math.min(24, Math.max(1, slot - 2));

  const valueAt = (one: ChartSeries, index: number): string => {
    const row = one.rows[index] ?? null;
    const value = row === null ? "—" : texts.valueText(result, row, plan.measure);
    return one.name === "" ? value : `${one.name}: ${value}`;
  };
  const tips = dates.map((date, index) => ({
    title: texts.dayText(date, true),
    lines: series.map((one) => valueAt(one, index)),
  }));
  const shown = active === null ? null : (tips[active] ?? null);
  return (
    <div>
      {series.length > 1 ? <Legend series={series} /> : null}
      <div ref={ref} className="relative">
        <svg
          viewBox={`0 0 ${String(width)} ${String(HEIGHT)}`}
          role="group"
          aria-label={alt}
          className="block h-auto w-full text-[11px]"
          data-testid="figure-time"
        >
          {ticks.map((tick) => (
            <g key={tick} aria-hidden="true">
              <line
                x1={start}
                x2={width - 6}
                y1={y(tick)}
                y2={y(tick)}
                className="stroke-border"
                strokeWidth="1"
              />
              <text x={start - 6} y={y(tick) + 4} textAnchor="end" className="fill-muted">
                {axis(tick)}
              </text>
            </g>
          ))}
          {dates.map((date, index) =>
            (dates.length - 1 - index) % every === 0 ? (
              <text
                key={date}
                aria-hidden="true"
                x={Math.min(
                  Math.max(x(index), widthOf(labels[index] ?? "") / 2),
                  width - widthOf(labels[index] ?? "") / 2,
                )}
                y={HEIGHT - 6}
                textAnchor="middle"
                className="fill-muted"
              >
                {labels[index]}
              </text>
            ) : null,
          )}
          {active === null || bars ? null : (
            <line
              aria-hidden="true"
              x1={x(active)}
              x2={x(active)}
              y1={TOP}
              y2={HEIGHT - BOTTOM}
              className="stroke-muted"
              strokeWidth="1"
            />
          )}
          {bars
            ? dates.map((date, index) => {
                const value = series[0]?.values[index] ?? 0;
                return value <= 0 ? null : (
                  <path
                    key={date}
                    aria-hidden="true"
                    d={columnPath(x(index) - thick / 2, y(value), thick, HEIGHT - BOTTOM)}
                    fill={active === index ? "var(--accent-hover)" : "var(--accent)"}
                  />
                );
              })
            : series.map((one, order) => (
                <SeriesLine
                  key={one.name}
                  values={one.values}
                  x={x}
                  y={y}
                  color={colorOf(order, series.length)}
                  active={active}
                />
              ))}
          {tips.map((tip, index) => (
            <rect
              key={dates[index]}
              ref={(node) => {
                refs.current[index] = node;
              }}
              x={start + slot * index}
              y={0}
              width={slot}
              height={HEIGHT - BOTTOM}
              fill="transparent"
              role="img"
              aria-label={`${tip.title}. ${tip.lines.join(". ")}`}
              tabIndex={roving === index ? 0 : -1}
              data-testid="figure-date"
              className={cn("outline-none", active === index && "stroke-ring")}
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
            />
          ))}
        </svg>
        {shown === null || active === null ? null : (
          <TipBox
            text={shown}
            className="top-1"
            style={
              x(active) > width / 2
                ? { right: `${String(Math.max(0, width - x(active) + 10))}px` }
                : { left: `${String(x(active) + 10)}px` }
            }
          />
        )}
      </div>
      {left === 0 ? null : (
        <p className="m-0 mt-1 text-[13px] text-muted">{t("moreInTable", { count: left })}</p>
      )}
    </div>
  );
}

/** A column with its top corners rounded, standing on the base. */
function columnPath(x: number, y: number, width: number, base: number): string {
  const radius = Math.min(4, width / 2, base - y);
  return `M${String(x)} ${String(base)}V${String(y + radius)}q0 ${String(-radius)} ${String(radius)} ${String(-radius)}h${String(width - 2 * radius)}q${String(radius)} 0 ${String(radius)} ${String(radius)}V${String(base)}z`;
}

function SeriesLine({
  values,
  x,
  y,
  color,
  active,
}: {
  values: readonly (number | null)[];
  x: (index: number) => number;
  y: (value: number) => number;
  color: string;
  active: number | null;
}) {
  const pieces = piecesOf(values);
  const last = pieces[pieces.length - 1];
  const end = last?.[last.length - 1];
  // A date alone, the last one and the one under the pointer have a dot
  const dots = new Set([
    ...pieces.flatMap((piece) => (piece.length === 1 ? piece : [])),
    ...(end === undefined ? [] : [end]),
    ...(active === null ? [] : [active]),
  ]);
  return (
    <g aria-hidden="true">
      {pieces.map((piece) => (
        <polyline
          key={piece[0]}
          points={piece
            .map((index) => `${String(x(index))},${String(y(values[index] ?? 0))}`)
            .join(" ")}
          fill="none"
          stroke={color}
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
        />
      ))}
      {[...dots].map((index) => {
        const value = values[index];
        return value === null || value === undefined ? null : (
          <circle
            key={index}
            cx={x(index)}
            cy={y(value)}
            r="4"
            fill={color}
            stroke="var(--surface)"
            strokeWidth="2"
          />
        );
      })}
    </g>
  );
}
