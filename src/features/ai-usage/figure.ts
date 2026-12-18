import type { ReportColumn, ReportResult } from "@/features/reports";

/** One line of a chart of the use: what it is about and its numbers, in the order of the columns. */
export interface FigureRow {
  name: string;
  values: readonly number[];
}

const column = (label: string, role: "group" | "measure", byDay: boolean): ReportColumn => ({
  key: label,
  role,
  type: role === "measure" ? "number" : byDay ? "date" : "text",
  label,
  operation: null,
  grain: byDay ? "day" : null,
});

/**
 * The use as an answer of the reports, so it is drawn by the same charts (a line along the days, or one bar for each name)
 * with its table. The first measure is the one drawn; the table has them all.
 */
export function usageFigure({
  title,
  group,
  measures,
  rows,
  range,
  byDay = false,
}: {
  title: string;
  /** The name of the first column ("Day", "Level"). */
  group: string;
  measures: readonly string[];
  rows: readonly FigureRow[];
  range: { from: string; to: string };
  byDay?: boolean;
}): ReportResult {
  return {
    query: {
      dataset: "ai_usage",
      title,
      measures: [],
      groups: [],
      columns: [],
      filters: [],
      period: "custom",
      from: range.from,
      to: range.to,
      order: null,
      limit: null,
      chart: byDay ? "line" : "bar",
    },
    dataset: { name: "ai_usage", label: title },
    reach: "all",
    chart: byDay ? "line" : "bar",
    columns: [
      column(group, "group", byDay),
      ...measures.map((label) => column(label, "measure", false)),
    ],
    rows: rows.map((row) => [row.name, ...row.values]),
    previous: null,
    range,
    zone: "UTC",
    truncated: false,
  };
}
