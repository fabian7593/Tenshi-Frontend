"use client";

import { useFormatter, useTranslations } from "next-intl";
import { changeOf, planOf } from "../chart-rules";
import type { ReportResult, ReportValue } from "../rules";
import { useReportTexts } from "../use-report-texts";

/**
 * One number (one per currency), as big as it is important, with the same one of the period before. How much it changed is
 * not painted green or red: more is not better in everything that can be asked.
 */
export function FigureNumber({ result }: { result: ReportResult }) {
  const t = useTranslations("reports");
  const format = useFormatter();
  const texts = useReportTexts();
  const plan = planOf(result);
  const rows: readonly (readonly ReportValue[])[] =
    result.rows.length > 0 ? result.rows : [result.columns.map(() => null)];
  const measures = result.columns.flatMap((column, index) =>
    column.role === "measure" ? [index] : [],
  );
  return (
    <div className="flex flex-wrap gap-x-8 gap-y-4" data-testid="figure-number">
      {rows.flatMap((row, at) =>
        measures.map((index) => {
          const before = (result.previous ?? []).find(
            (item) => plan.currency < 0 || item[plan.currency] === row[plan.currency],
          );
          const change = changeOf(row[index], before?.[index]);
          const column = result.columns[index];
          return (
            <div key={`${String(at)}-${String(index)}`} className="flex min-w-0 flex-col gap-1">
              {measures.length > 1 && column !== undefined ? (
                <span className="text-[13px] text-muted">{texts.columnTitle(column)}</span>
              ) : null}
              <span className="text-[clamp(1.75rem,6vw,2.5rem)] font-semibold leading-none [overflow-wrap:anywhere]">
                {texts.valueText(result, row, index)}
              </span>
              {before?.[index] === undefined || before[index] === null ? null : (
                <span className="text-[13px] text-muted">
                  {change === null
                    ? t("before", { value: texts.valueText(result, before, index) })
                    : t("beforeChange", {
                        value: texts.valueText(result, before, index),
                        change: format.number(change, {
                          style: "percent",
                          maximumFractionDigits: 0,
                          signDisplay: "exceptZero",
                        }),
                      })}
                </span>
              )}
            </div>
          );
        }),
      )}
    </div>
  );
}
