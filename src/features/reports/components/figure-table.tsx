"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/components/ui";
import type { ReportResult } from "../rules";
import { useReportTexts } from "../use-report-texts";

/** The answer as a table: every row that came, with the numbers to the right. The currency is in each amount. */
export function FigureTable({ result, caption }: { result: ReportResult; caption: string }) {
  const t = useTranslations("reports");
  const texts = useReportTexts();
  const columns = result.columns.flatMap((column, index) =>
    column.role === "currency" ? [] : [{ column, index }],
  );
  const toRight = (type: string) => type === "number" || type === "money";
  return (
    <div className="flex flex-col gap-2">
      {/* It may scroll both ways, so the keyboard must reach it */}
      <div
        role="region"
        aria-label={caption}
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
        className="max-h-80 overflow-auto rounded-sm focus-visible:outline-2 focus-visible:outline-accent"
        data-testid="figure-table"
      >
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map(({ column, index }) => (
                <th
                  key={index}
                  scope="col"
                  className={cn(
                    "sticky top-0 bg-surface px-3 py-2 text-[13px] font-medium text-muted",
                    toRight(column.type) || column.role === "measure" ? "text-end" : "text-start",
                  )}
                >
                  {texts.columnTitle(column)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {result.rows.map((row, at) => (
              <tr key={at}>
                {columns.map(({ column, index }) => (
                  <td
                    key={index}
                    className={cn(
                      "border-t border-border px-3 py-2",
                      toRight(column.type) || column.role === "measure"
                        ? "whitespace-nowrap text-end tabular-nums"
                        : "[overflow-wrap:anywhere]",
                    )}
                  >
                    {texts.valueText(result, row, index)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {result.truncated ? (
        <p className="m-0 text-[13px] text-muted">
          {t("truncated", { count: result.rows.length })}
        </p>
      ) : null}
    </div>
  );
}
