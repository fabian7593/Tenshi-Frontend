/**
 * The rows of the reports of the mock and the small engine that answers a query over them: it filters, groups and adds, so
 * a chart of the tests shows the numbers of its query and not a fixed picture. "Today" is 2026-12-15. Test-only.
 */

export interface MockQuery {
  dataset: string;
  title: string;
  measures: string[];
  groups: string[];
  columns: string[];
  filters: { field: string; op: string; value: unknown }[];
  period: string;
  from: string | null;
  to: string | null;
  order: { by: string; dir: string } | null;
  limit: number | null;
  chart: string;
}

type Value = string | number | null;
type Row = Record<string, Value>;

const ROLE_CHOICES = ["Owner", "Manager", "Member"].map((label) => ({ value: label, label }));
const KIND_CHOICES = ["Chat", "Reports"].map((label) => ({ value: label, label }));
const field = (
  name: string,
  label: string,
  type: string,
  extra: { choices?: { value: string; label: string }[]; sensitive?: boolean } = {},
) => ({
  name,
  label,
  type,
  choices: extra.choices ?? null,
  sensitive: extra.sensitive ?? false,
});

export const CATALOG = [
  {
    name: "members",
    label: "Team",
    description: "The people of the company, with their role.",
    reach: "all",
    date: "joined",
    fields: [
      field("person", "Person", "text"),
      field("role", "Role", "choice", { choices: ROLE_CHOICES }),
      field("joined", "Joined", "date"),
      field("email", "Email", "text", { sensitive: true }),
    ],
  },
  {
    name: "ai_usage",
    label: "Use of the AI",
    description: "The credits each person used, and for what.",
    reach: "all",
    date: "date",
    fields: [
      field("person", "Person", "text"),
      field("kind", "Used for", "choice", { choices: KIND_CHOICES }),
      field("date", "Date", "date"),
      field("credits", "Credits", "number"),
    ],
  },
];

const ROWS: Record<string, Row[]> = {
  members: [
    { person: "Olivia Owner", role: "Owner", joined: "2026-03-02", email: "olivia@example.com" },
    { person: "Mateo Reyes", role: "Manager", joined: "2026-10-14", email: "mateo@example.com" },
    { person: "Ana Solano", role: "Member", joined: "2026-12-03", email: "ana@example.com" },
    { person: "Luis Mora", role: "Member", joined: "2026-12-11", email: "luis@example.com" },
  ],
  ai_usage: [
    { person: "Olivia Owner", kind: "Chat", date: "2026-11-20", credits: 40 },
    { person: "Olivia Owner", kind: "Chat", date: "2026-12-10", credits: 120 },
    { person: "Mateo Reyes", kind: "Reports", date: "2026-12-10", credits: 30 },
    { person: "Olivia Owner", kind: "Reports", date: "2026-12-14", credits: 200 },
    { person: "Ana Solano", kind: "Chat", date: "2026-12-15", credits: 10 },
  ],
};

/** The first day of a period, counted from 2026-12-15. */
const STARTS: Record<string, string> = {
  today: "2026-12-15",
  this_month: "2026-12-01",
  this_year: "2026-01-01",
};

/** "last_45_days" and the like: today and the ones before it (months and years from their first day). */
function rollingStart(period: string): string | null {
  const [, count, unit] = /^last_(\d+)_(days|weeks|months|years)$/.exec(period) ?? [];
  if (count === undefined) return null;
  const back = Number(count) - 1;
  const start =
    unit === "days"
      ? Date.UTC(2026, 11, 15 - back)
      : unit === "weeks"
        ? Date.UTC(2026, 11, 14 - back * 7)
        : unit === "months"
          ? Date.UTC(2026, 11 - back, 1)
          : Date.UTC(2026 - back, 0, 1);
  return new Date(start).toISOString().slice(0, 10);
}

const CUT: Record<string, number> = { day: 10, week: 10, month: 7, year: 4 };

function passes(row: Row, filter: MockQuery["filters"][number]): boolean {
  const value = row[filter.field] ?? null;
  const wanted = Array.isArray(filter.value) ? filter.value.map(String) : [String(filter.value)];
  if (filter.op === "is") return wanted.includes(String(value));
  if (filter.op === "is_not") return !wanted.includes(String(value));
  if (filter.op === "contains")
    return String(value).toLowerCase().includes(String(wanted[0]).toLowerCase());
  return true;
}

const measured = (rows: Row[], measure: string): number => {
  if (measure === "count") return rows.length;
  const [operation = "", name = ""] = measure.split(":");
  const values = rows.map((row) => Number(row[name] ?? 0));
  if (operation === "max") return Math.max(...values);
  if (operation === "min") return Math.min(...values);
  if (operation === "distinct") return new Set(rows.map((row) => row[name])).size;
  const total = values.reduce((sum, value) => sum + value, 0);
  return operation === "avg" ? total / Math.max(1, values.length) : total;
};

/** The answer of [query], or null when its data does not exist (the backend refuses it). */
export function answerOf(query: MockQuery) {
  const dataset = CATALOG.find((item) => item.name === query.dataset);
  const all = ROWS[query.dataset];
  if (dataset === undefined || all === undefined) return null;
  const from =
    query.period === "custom" ? query.from : (STARTS[query.period] ?? rollingStart(query.period));
  const to = query.period === "custom" ? query.to : from === null ? null : "2026-12-15";
  const day = (row: Row) => String(row[dataset.date]);
  const rows = all.filter(
    (row) =>
      (from === null || day(row) >= from) &&
      (to === null || day(row) <= to) &&
      query.filters.every((filter) => passes(row, filter)),
  );
  const columnOf = (name: string, role: string, grain: string | null = null) => {
    const found = dataset.fields.find((item) => item.name === name);
    return {
      key: grain === null ? name : `${name}:${grain}`,
      role,
      type: found?.type ?? "text",
      label: found?.label ?? null,
      operation: null as string | null,
      grain,
    };
  };
  const base = {
    query,
    dataset: { name: dataset.name, label: dataset.label },
    reach: "all",
    previous: null as Value[][] | null,
    range: { from, to },
    zone: "UTC",
    truncated: false,
  };
  if (query.measures.length === 0)
    return {
      ...base,
      chart: "table",
      columns: query.columns.map((name) => columnOf(name, "field")),
      rows: rows
        .slice(0, query.limit ?? rows.length)
        .map((row) => query.columns.map((name) => row[name] ?? null)),
    };
  const groups = query.groups.map((group) => {
    const [name = "", grain = null] = group.split(":");
    return { name, grain };
  });
  const measures = query.measures.map((measure) => {
    const [operation = "", name = ""] = measure.split(":");
    return { ...columnOf(name, "measure"), key: measure, type: "number", operation };
  });
  const keyOf = (row: Row): Value[] =>
    groups.map(({ name, grain }) =>
      grain === null ? (row[name] ?? null) : String(row[name]).slice(0, CUT[grain] ?? 10),
    );
  const parts = new Map<string, { key: Value[]; rows: Row[] }>();
  for (const row of rows) {
    const key = keyOf(row);
    const part = parts.get(JSON.stringify(key)) ?? { key, rows: [] };
    part.rows.push(row);
    parts.set(JSON.stringify(key), part);
  }
  if (groups.length === 0) parts.set("[]", { key: [], rows });
  const byTime = groups.some(({ grain }) => grain !== null);
  const automatic = groups.length === 0 ? "number" : byTime ? "line" : "bar";
  return {
    ...base,
    chart: query.chart === "auto" ? automatic : query.chart,
    columns: [...groups.map(({ name, grain }) => columnOf(name, "group", grain)), ...measures],
    rows: [...parts.values()]
      .sort((a, b) =>
        byTime
          ? JSON.stringify(a.key).localeCompare(JSON.stringify(b.key))
          : b.rows.length - a.rows.length,
      )
      .map((part) => [
        ...part.key,
        ...query.measures.map((measure) => measured(part.rows, measure)),
      ]),
  };
}
