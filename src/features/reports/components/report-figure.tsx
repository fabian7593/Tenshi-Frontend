"use client";

import { useTranslations } from "next-intl";
import { isByTime } from "../chart-rules";
import type { ReportResult } from "../rules";
import { FigureBars } from "./figure-bars";
import { FigureNumber } from "./figure-number";
import { FigureTable } from "./figure-table";
import { FigureTime } from "./figure-time";

/** An answer of the reports, drawn as its shape says, with the same numbers in a table. [title] names it for readers. */
export function ReportFigure({ result, title }: { result: ReportResult; title: string }) {
  const t = useTranslations("reports");
  if (result.chart === "number") return <FigureNumber result={result} />;
  if (result.rows.length === 0)
    return (
      <p className="m-0 py-6 text-center text-sm text-muted" data-testid="figure-empty">
        {t("empty")}
      </p>
    );
  if (result.chart === "table") return <FigureTable result={result} caption={title} />;
  return (
    <div className="flex flex-col gap-3">
      {isByTime(result) ? (
        <FigureTime result={result} alt={title} />
      ) : (
        <FigureBars result={result} alt={title} />
      )}
      <details className="text-sm">
        <summary className="cursor-pointer text-muted hover:text-text focus-visible:outline-2 focus-visible:outline-accent">
          {t("asTable")}
        </summary>
        <div className="mt-2">
          <FigureTable result={result} caption={title} />
        </div>
      </details>
    </div>
  );
}
