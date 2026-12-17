"use client";

import { useTranslations } from "next-intl";
import { TipBox, cn, useRoving } from "@/components/ui";
import { MAX_BARS, nameColumns, planOf } from "../chart-rules";
import type { ReportResult } from "../rules";
import { useReportTexts } from "../use-report-texts";

/**
 * One bar per group, the biggest first as the answer brings them: the name, the bar and its exact value. The first ones;
 * the rest is in the table. Each row is one target for the mouse, a finger or the arrows.
 */
export function FigureBars({ result, alt }: { result: ReportResult; alt: string }) {
  const t = useTranslations("reports");
  const texts = useReportTexts();
  const plan = planOf(result);
  const shown = result.rows.slice(0, MAX_BARS);
  const left = result.rows.length - shown.length;
  const { refs, active, setActive, roving, setRoving, move } = useRoving(shown.length, true);
  const valueOf = (row: (typeof shown)[number]) => Math.max(0, Number(row[plan.measure] ?? 0));
  const max = Math.max(0, ...shown.map(valueOf));
  // Every bar keeps the same room for its value after it, so their lengths compare truly
  const longest = Math.max(
    0,
    ...shown.map((row) => texts.valueText(result, row, plan.measure).length),
  );
  const room = `${String(longest * 0.65 + 0.75)}em`;
  const measure = result.columns[plan.measure];
  const measureTitle = measure === undefined ? "" : texts.columnTitle(measure);
  return (
    <div>
      <div
        role="group"
        aria-label={alt}
        className="grid grid-cols-[fit-content(50%)_minmax(0,1fr)] gap-x-3 gap-y-0.5"
        data-testid="figure-bars"
      >
        {shown.map((row, index) => {
          const name = nameColumns(plan)
            .map((column) => texts.valueText(result, row, column))
            .join(" · ");
          const value = texts.valueText(result, row, plan.measure);
          const share = max <= 0 ? 0 : (valueOf(row) / max) * 100;
          return (
            // A read-only picture of one value that the tooltip describes; it is focusable on purpose
            // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions
            <div
              key={`${name}-${String(index)}`}
              ref={(node) => {
                refs.current[index] = node;
              }}
              role="img"
              aria-label={`${name}: ${value}`}
              tabIndex={roving === index ? 0 : -1}
              data-testid="figure-bar"
              className={cn(
                "relative col-span-2 grid grid-cols-subgrid items-center rounded-sm px-1 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring",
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
              <span aria-hidden="true" className="truncate">
                {name}
              </span>
              <span aria-hidden="true" className="flex min-w-0 items-center gap-2">
                <span
                  className="h-3.5 min-w-0.5 shrink-0 rounded-e-sm bg-accent"
                  style={{ width: `calc((100% - ${room}) * ${String(share / 100)})` }}
                />
                <span className="shrink-0 font-medium tabular-nums">{value}</span>
              </span>
              {active === index ? (
                <TipBox
                  text={{ title: name, lines: [`${measureTitle}: ${value}`] }}
                  className="end-0 top-full mt-1"
                />
              ) : null}
            </div>
          );
        })}
      </div>
      {left === 0 ? null : (
        <p className="m-0 mt-1 text-[13px] text-muted">{t("moreInTable", { count: left })}</p>
      )}
    </div>
  );
}
