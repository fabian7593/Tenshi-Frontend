/**
 * Step 6, the reports and the dashboards (d20, d35 to d39): a query is written with names of the catalog (what this person
 * may ask), and its answer comes ready to draw. Pure: what the pages, the actions and the charts share. The backend checks
 * every query again (tenshi/reports/ReportQuery.ts) and decides.
 */

export const REPORT_PERIODS = [
  "today",
  "yesterday",
  "this_week",
  "last_week",
  "last_7_days",
  "last_30_days",
  "this_month",
  "last_month",
  "last_12_months",
  "this_year",
  "last_year",
  "all",
  "custom",
] as const;
/** "The last 45 days": the most of each unit, as the backend takes them (tenshi/reports/ReportPeriods.ts). */
export const ROLLING_MAX = { days: 999, weeks: 260, months: 120, years: 20 } as const;
export type RollingUnit = keyof typeof ROLLING_MAX;
export const ROLLING_UNITS = ["days", "weeks", "months", "years"] as const satisfies RollingUnit[];
export type ReportPeriod = (typeof REPORT_PERIODS)[number] | `last_${number}_${RollingUnit}`;

const ROLLING = /^last_([1-9]\d{0,2})_(days|weeks|months|years)$/;

/** How many of which unit [period] looks back ("last_45_days"), or null when it is another kind. */
export function rollingOf(period: string): { count: number; unit: RollingUnit } | null {
  const [, count, name] = ROLLING.exec(period) ?? [];
  const unit = ROLLING_UNITS.find((item) => item === name);
  if (unit === undefined || Number(count) > ROLLING_MAX[unit]) return null;
  return { count: Number(count), unit };
}

/** "The last [count] [unit]", never more than the most of its unit nor less than one. */
export const rollingPeriod = (count: number, unit: RollingUnit): ReportPeriod =>
  `last_${Math.min(ROLLING_MAX[unit], Math.max(1, Math.round(count)))}_${unit}`;

/** [text] as a period: one of the list or "last_45_days", or null. */
export function periodOf(text: unknown): ReportPeriod | null {
  const listed = REPORT_PERIODS.find((name) => name === text);
  if (listed !== undefined) return listed;
  const rolling = typeof text === "string" ? rollingOf(text) : null;
  return rolling === null ? null : rollingPeriod(rolling.count, rolling.unit);
}

export const REPORT_GRAINS = ["day", "week", "month", "year"] as const;
export type ReportGrain = (typeof REPORT_GRAINS)[number];
export const REPORT_OPERATIONS = ["sum", "avg", "min", "max", "distinct"] as const;
export type ReportOperation = (typeof REPORT_OPERATIONS)[number];
export const REPORT_CHARTS = ["auto", "number", "line", "bar", "table"] as const;
export type ReportChart = (typeof REPORT_CHARTS)[number];
export const REPORT_FILTERS = [
  "is",
  "is_not",
  "contains",
  "gt",
  "gte",
  "lt",
  "lte",
  "empty",
  "not_empty",
] as const;
export type ReportFilterOp = (typeof REPORT_FILTERS)[number];
export const FIELD_TYPES = ["text", "choice", "number", "money", "date", "boolean"] as const;
export type FieldType = (typeof FIELD_TYPES)[number];
export const WIDGET_SIZES = ["small", "medium", "wide"] as const;
export type WidgetSize = (typeof WIDGET_SIZES)[number];
export const DASHBOARD_ORIGINS = ["mine", "company", "agency", "app"] as const;
export type DashboardOrigin = (typeof DASHBOARD_ORIGINS)[number];
export const EXPORT_FORMATS = ["xlsx", "pdf", "pptx", "csv"] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];

/** The most of each part of a query (the backend has the same ones). */
export const QUERY_MAX = { measures: 4, groups: 2, columns: 12, filters: 8 } as const;
export const DASHBOARD_MAX = {
  title: 80,
  description: 160,
  widgetTitle: 120,
  question: 500,
} as const;

/** The id of a dashboard: a number, or the name of one of the app. */
export const DASHBOARD_ID = /^[a-z0-9-]{1,60}$/;
export const WIDGET_ID = /^[A-Za-z0-9_-]{1,40}$/;
export const DAY = /^\d{4}-\d{2}-\d{2}$/;

/* ---------- The catalog ---------- */

export interface FieldChoice {
  value: string;
  label: string;
}
export interface CatalogField {
  name: string;
  label: string;
  type: FieldType;
  choices: readonly FieldChoice[] | null;
  /** Never sent to a model (an email); a person may add it by hand. */
  sensitive: boolean;
}
export interface CatalogDataset {
  name: string;
  label: string;
  description: string;
  /** own: the person reads only what is theirs. */
  reach: "all" | "own";
  /** The date the periods use. */
  date: string;
  fields: readonly CatalogField[];
}
export interface ReportCatalog {
  datasets: readonly CatalogDataset[];
  /** Whether the AI writes a query from a question. */
  ai: boolean;
  zone: string;
  limits: { rows: number; exportRows: number; widgets: number };
}

/* ---------- The query and its answer ---------- */

export type FilterValue = string | number | boolean | readonly (string | number)[] | null;
export interface ReportFilter {
  field: string;
  op: ReportFilterOp;
  value: FilterValue;
}
export interface ReportQuery {
  dataset: string;
  title: string;
  /** "count" or "<operation>:<field>" */
  measures: readonly string[];
  /** "<field>", or "<field>:<grain>" for a date */
  groups: readonly string[];
  /** The fields of a list of rows (without measures nor groups) */
  columns: readonly string[];
  filters: readonly ReportFilter[];
  period: ReportPeriod;
  from: string | null;
  to: string | null;
  order: { by: string; dir: "asc" | "desc" } | null;
  limit: number | null;
  chart: ReportChart;
}

export type ReportValue = string | number | boolean | null;
export interface ReportColumn {
  key: string;
  role: "group" | "measure" | "field" | "currency";
  type: FieldType | "currency";
  label: string | null;
  operation: string | null;
  grain: ReportGrain | null;
}
export interface ReportResult {
  query: ReportQuery;
  dataset: { name: string; label: string };
  reach: "all" | "own";
  chart: Exclude<ReportChart, "auto">;
  columns: readonly ReportColumn[];
  rows: readonly (readonly ReportValue[])[];
  previous: readonly (readonly ReportValue[])[] | null;
  range: { from: string | null; to: string | null };
  zone: string;
  truncated: boolean;
}

/** Why a chart of a dashboard has no answer; the others keep theirs. */
export const WIDGET_PROBLEMS = ["invalid", "no_access", "too_slow", "failed"] as const;
export type WidgetProblem = (typeof WIDGET_PROBLEMS)[number];
export interface WidgetAnswer {
  id: string;
  result: ReportResult | null;
  problem: WidgetProblem | null;
}

/** How wide a chart begins: a number takes a third of the row, a list all of it. */
export const sizeOfAnswer = (result: Pick<ReportResult, "chart">): WidgetSize =>
  result.chart === "number" ? "small" : result.chart === "table" ? "wide" : "medium";

/* ---------- The dashboards ---------- */

export interface Widget {
  id: string;
  title: string;
  size: WidgetSize;
  query: ReportQuery;
}
export interface DashboardRow {
  id: string;
  origin: DashboardOrigin;
  title: string;
  description: string;
  charts: number;
  canEdit: boolean;
  /** Who sees one of the company: null everybody (and null when the reader does not decide it). */
  roles: readonly string[] | null;
  sharedWithClients: boolean;
}
export interface DashboardView extends DashboardRow {
  widgets: readonly Widget[];
}
export interface DashboardList {
  dashboards: readonly DashboardRow[];
  canManage: boolean;
  canShare: boolean;
  roles: readonly { code: string; name: string }[];
  limits: { mine: number; company: number; widgets: number };
}
/** A dashboard as it is saved: whole, each time. */
export interface DashboardDraft {
  scope: "person" | "space";
  title: string;
  description: string;
  widgets: readonly Widget[];
  roles: readonly string[] | null;
  sharedWithClients: boolean | null;
}

export const draftOfDashboard = (board: DashboardView): DashboardDraft => ({
  scope: board.origin === "mine" ? "person" : "space",
  title: board.title,
  description: board.description,
  widgets: board.widgets,
  roles: board.roles,
  sharedWithClients: board.origin === "mine" ? null : board.sharedWithClients,
});

/** The dashboards in the order of the page, each group with at least one. */
export const dashboardsByOrigin = (
  rows: readonly DashboardRow[],
): { origin: DashboardOrigin; rows: DashboardRow[] }[] =>
  DASHBOARD_ORIGINS.map((origin) => ({
    origin,
    rows: rows.filter((row) => row.origin === origin),
  })).filter((group) => group.rows.length > 0);

/** The chart [id] one place before or after; the same list when it is already at that end. */
export function movedWidget(widgets: readonly Widget[], id: string, by: -1 | 1): readonly Widget[] {
  const at = widgets.findIndex((widget) => widget.id === id);
  const other = widgets[at + by];
  const moving = widgets[at];
  if (moving === undefined || other === undefined) return widgets;
  return widgets.map((widget, index) =>
    index === at ? other : index === at + by ? moving : widget,
  );
}

/** An id no other chart of the dashboard has. */
export function newWidgetId(widgets: readonly Widget[]): string {
  const used = new Set(widgets.map((widget) => widget.id));
  let next = widgets.length + 1;
  while (used.has(`w${String(next)}`)) next += 1;
  return `w${String(next)}`;
}

/* ---------- The period of a whole dashboard, in the address of the page ---------- */

export interface BoardPeriod {
  period: ReportPeriod;
  from: string | null;
  to: string | null;
}

type Params = Readonly<Record<string, string | string[] | undefined>>;

/** `?period=last_month`, `?period=last_45_days` or `?period=custom&from=…&to=…`; null: as each chart says. */
export function readBoardPeriod(params: Params): BoardPeriod | null {
  const one = (name: string) => {
    const value = params[name];
    return typeof value === "string" ? value : "";
  };
  const period = periodOf(one("period"));
  if (period === null) return null;
  if (period !== "custom") return { period, from: null, to: null };
  const day = (name: string) => (DAY.test(one(name)) ? one(name) : null);
  const [from, to] = [day("from"), day("to")];
  if (from === null && to === null) return null;
  return from !== null && to !== null && from > to
    ? { period, from: to, to: from }
    : { period, from, to };
}

export function boardPeriodSearch(chosen: BoardPeriod | null): string {
  if (chosen === null) return "";
  const params = new URLSearchParams({ period: chosen.period });
  if (chosen.from !== null) params.set("from", chosen.from);
  if (chosen.to !== null) params.set("to", chosen.to);
  return `?${params.toString()}`;
}

/** A custom period needs one day at least, and in order. */
export const periodReady = (chosen: BoardPeriod): boolean =>
  chosen.period !== "custom" ||
  ((chosen.from !== null || chosen.to !== null) &&
    (chosen.from === null || chosen.to === null || chosen.from <= chosen.to));
