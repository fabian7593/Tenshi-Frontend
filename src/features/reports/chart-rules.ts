import type { ReportResult, ReportValue } from "./rules";

/**
 * What a chart draws of an answer, without knowing how: its columns by their role, the lines along the time and the numbers
 * of the axis. The same choices as the files of the backend (tenshi/reports/files/ReportChart.ts), so the page and the PDF
 * of a dashboard are the same picture.
 */

/** The bars of one chart; the rest is in the table. */
export const MAX_BARS = 12;
/** The lines of one chart: as many as the colors that can be told apart. */
export const MAX_SERIES = 5;

export interface ChartPlan {
  group: number[];
  measure: number;
  currency: number;
  currencies: string[];
}

export function planOf(result: Pick<ReportResult, "columns" | "rows">): ChartPlan {
  const { columns, rows } = result;
  const currency = columns.findIndex((column) => column.role === "currency");
  return {
    group: columns.flatMap((column, index) => (column.role === "group" ? [index] : [])),
    measure: columns.findIndex((column) => column.role === "measure"),
    currency,
    currencies: currency < 0 ? [] : [...new Set(rows.map((row) => String(row[currency] ?? "")))],
  };
}

/** The columns that name a bar or a line: what it is grouped by, and the currency when there are several. */
export const nameColumns = (plan: ChartPlan): number[] => [
  ...plan.group,
  ...(plan.currencies.length > 1 ? [plan.currency] : []),
];

export const isByTime = (result: Pick<ReportResult, "columns">): boolean =>
  result.columns.some((column) => column.role === "group" && column.grain !== null);

export interface ChartSeries {
  name: string;
  /** One per date, in order; null: there is no value (an average of nothing), which is a gap and not a 0. */
  values: (number | null)[];
  /** The row of each date, which writes its exact value (an amount, in its currency). */
  rows: (readonly ReportValue[] | null)[];
}
export interface TimeSeries {
  dates: string[];
  series: ChartSeries[];
  /** How many lines are only in the table. */
  left: number;
}

/** The lines along the time, the biggest first. [nameOf] writes a value as a person reads it. */
export function timeSeriesOf(
  result: Pick<ReportResult, "columns" | "rows">,
  nameOf: (row: readonly ReportValue[], index: number) => string,
): TimeSeries {
  const plan = planOf(result);
  const time = result.columns.findIndex(
    (column) => column.role === "group" && column.grain !== null,
  );
  const others = nameColumns(plan).filter((index) => index !== time);
  const rows = result.rows.filter((row) => row[time] !== null && row[time] !== undefined);
  const dates = [...new Set(rows.map((row) => String(row[time])))].sort();
  const at = new Map(dates.map((date, index) => [date, index]));
  const lines = new Map<string, ChartSeries & { total: number }>();
  for (const row of rows) {
    const name = others.map((index) => nameOf(row, index)).join(" · ");
    const line = lines.get(name) ?? {
      name,
      total: 0,
      values: dates.map(() => null),
      rows: dates.map(() => null),
    };
    const raw = row[plan.measure];
    const value = raw === null || raw === undefined ? null : Number(raw);
    const index = at.get(String(row[time])) ?? 0;
    line.values[index] = value;
    line.rows[index] = row;
    line.total += value ?? 0;
    lines.set(name, line);
  }
  const all = [...lines.values()].sort((a, b) => b.total - a.total);
  return {
    dates,
    series: all
      .slice(0, MAX_SERIES)
      .map(({ name, values, rows: own }) => ({ name, values, rows: own })),
    left: Math.max(0, all.length - MAX_SERIES),
  };
}

/** The top of the axis and its lines: round numbers, from 0, four or five of them. */
export function niceScale(max: number, whole: boolean): { top: number; ticks: number[] } {
  if (max <= 0) return { top: 1, ticks: [0, 1] };
  const raw = max / 4;
  const power = 10 ** Math.floor(Math.log10(raw));
  const nice = [1, 2, 2.5, 5, 10].find((step) => step * power >= raw - 1e-9) ?? 10;
  let step = nice * power;
  if (whole) step = Math.max(1, Math.ceil(step));
  const count = Math.ceil(max / step - 1e-9);
  return {
    top: step * count,
    ticks: Array.from({ length: count + 1 }, (_one, index) => index * step),
  };
}

/** How much a number changed from the period before, as a share (0.12 = 12 % more); null when there is nothing to compare. */
export function changeOf(
  now: ReportValue | undefined,
  before: ReportValue | undefined,
): number | null {
  if (typeof now !== "number" || typeof before !== "number" || before === 0) return null;
  return (now - before) / Math.abs(before);
}
