import {
  QUERY_MAX,
  REPORT_GRAINS,
  type CatalogDataset,
  type CatalogField,
  type FieldType,
  type FilterValue,
  type ReportChart,
  type ReportFilterOp,
  type ReportOperation,
  type ReportQuery,
} from "./rules";

/**
 * A query written by hand (P23): what may be chosen of a dataset. The same closed lists the AI has, plus the sensitive
 * fields, which only a person may add.
 */

const OPERATIONS_OF: Record<FieldType, readonly ReportOperation[]> = {
  number: ["sum", "avg", "min", "max", "distinct"],
  money: ["sum", "avg", "min", "max"],
  text: ["distinct"],
  choice: ["distinct"],
  date: ["min", "max"],
  boolean: [],
};
const FILTERS_OF: Record<FieldType, readonly ReportFilterOp[]> = {
  text: ["is", "is_not", "contains", "empty", "not_empty"],
  choice: ["is", "is_not", "empty", "not_empty"],
  number: ["is", "is_not", "gt", "gte", "lt", "lte", "empty", "not_empty"],
  money: ["is", "gt", "gte", "lt", "lte"],
  date: ["is", "gte", "lte", "gt", "lt", "empty", "not_empty"],
  boolean: ["is"],
};

export const filtersOf = (type: FieldType): readonly ReportFilterOp[] => FILTERS_OF[type];
export const needsValue = (op: ReportFilterOp): boolean => op !== "empty" && op !== "not_empty";

export const fieldOf = (dataset: CatalogDataset, name: string): CatalogField | undefined =>
  dataset.fields.find((field) => field.name === name);

/** "sum:credits" → its operation and its field; "count" has no field. */
export function measureParts(measure: string): { operation: string; field: string | null } {
  const at = measure.indexOf(":");
  return at < 0
    ? { operation: measure, field: null }
    : { operation: measure.slice(0, at), field: measure.slice(at + 1) };
}
/** "joined:month" → the field and its step. */
export function groupParts(group: string): { field: string; grain: string | null } {
  const at = group.indexOf(":");
  return at < 0
    ? { field: group, grain: null }
    : { field: group.slice(0, at), grain: group.slice(at + 1) };
}

/** What may be counted of a dataset: how many, and each field with the operations of its type. */
export const measuresOf = (dataset: CatalogDataset): string[] => [
  "count",
  ...dataset.fields.flatMap((field) =>
    OPERATIONS_OF[field.type].map((operation) => `${operation}:${field.name}`),
  ),
];

/** By what: each field (an amount is not one), and a date with its steps. */
export const groupsOf = (dataset: CatalogDataset): string[] =>
  dataset.fields.flatMap((field) =>
    field.type === "money"
      ? []
      : field.type === "date"
        ? REPORT_GRAINS.map((grain) => `${field.name}:${grain}`)
        : [field.name],
  );

/** The shapes an answer may have: without groups it is a number, a list is always a table. */
export function chartsOf(
  query: Pick<ReportQuery, "measures" | "groups" | "columns">,
): ReportChart[] {
  if (query.columns.length > 0) return ["auto"];
  if (query.groups.length === 0) return ["auto", "table"];
  const dates = query.groups.filter((group) => group.includes(":")).length;
  if (query.measures.length > 1 || dates > 1) return ["auto"];
  if (dates === 1)
    return query.groups.length === 1 ? ["auto", "line", "bar", "table"] : ["auto", "line", "table"];
  return ["auto", "bar", "table"];
}

/** A new query of [dataset]: how many there are, this month. */
export const emptyQuery = (dataset: string): ReportQuery => ({
  dataset,
  title: "",
  measures: ["count"],
  groups: [],
  columns: [],
  filters: [],
  period: "this_month",
  from: null,
  to: null,
  order: null,
  limit: null,
  chart: "auto",
});

/** [query] with a part changed, still in one piece: no order by what is gone, no shape that does not fit, no repeated name. */
export function changedQuery(query: ReportQuery, change: Partial<ReportQuery>): ReportQuery {
  const next = { ...query, ...change };
  const unique = (names: readonly string[], max: number) => [...new Set(names)].slice(0, max);
  const fixed: ReportQuery = {
    ...next,
    measures: unique(next.measures, QUERY_MAX.measures),
    groups: unique(next.groups, QUERY_MAX.groups),
    columns: unique(next.columns, QUERY_MAX.columns),
  };
  const sortable = [...fixed.measures, ...fixed.groups, ...fixed.columns];
  return {
    ...fixed,
    order: fixed.order !== null && sortable.includes(fixed.order.by) ? fixed.order : null,
    chart: chartsOf(fixed).includes(fixed.chart) ? fixed.chart : "auto",
  };
}

/** From counting to a list of rows: its first fields that are not sensitive. And back: how many. */
export const asList = (query: ReportQuery, dataset: CatalogDataset): ReportQuery =>
  changedQuery(query, {
    measures: [],
    groups: [],
    columns: dataset.fields
      .filter((field) => !field.sensitive)
      .slice(0, 4)
      .map((field) => field.name),
  });
export const asCount = (query: ReportQuery): ReportQuery =>
  changedQuery(query, { measures: ["count"], groups: [], columns: [] });

/** Whether [query] may be asked: something to show, every filter with its value, and the days of a custom period. */
export const queryReady = (query: ReportQuery): boolean =>
  query.measures.length + query.groups.length + query.columns.length > 0 &&
  query.filters.every((filter) => !needsValue(filter.op) || hasValue(filter.value)) &&
  (query.period !== "custom" ||
    ((query.from !== null || query.to !== null) &&
      (query.from === null || query.to === null || query.from <= query.to)));

const hasValue = (value: FilterValue): boolean =>
  value !== null && value !== "" && (!Array.isArray(value) || value.length > 0);

/** The values of a filter as a list ("is" takes one or several). */
export const valuesOf = (value: FilterValue): string[] =>
  value === null || value === "" ? [] : Array.isArray(value) ? value.map(String) : [String(value)];
