import { z } from "zod";
import {
  DASHBOARD_ORIGINS,
  FIELD_TYPES,
  REPORT_CHARTS,
  REPORT_FILTERS,
  REPORT_GRAINS,
  WIDGET_PROBLEMS,
  WIDGET_SIZES,
  periodOf,
  type DashboardRow,
  type ReportCatalog,
  type ReportPeriod,
} from "../rules";

/** Step 6: what the backend answers about the reports (3.1.25), read before anything uses it. */

export const queryWire = z.object({
  dataset: z.string(),
  title: z.string(),
  measures: z.array(z.string()),
  groups: z.array(z.string()),
  columns: z.array(z.string()),
  filters: z.array(
    z.object({
      field: z.string(),
      op: z.enum(REPORT_FILTERS),
      value: z
        .union([z.string(), z.number(), z.boolean(), z.array(z.union([z.string(), z.number()]))])
        .nullable(),
    }),
  ),
  period: z.custom<ReportPeriod>((value) => periodOf(value) !== null),
  from: z.string().nullable(),
  to: z.string().nullable(),
  order: z.object({ by: z.string(), dir: z.enum(["asc", "desc"]) }).nullable(),
  limit: z.number().nullable(),
  chart: z.enum(REPORT_CHARTS),
});

const rowWire = z.array(z.union([z.string(), z.number(), z.boolean()]).nullable());

export const resultWire = z.object({
  query: queryWire,
  dataset: z.object({ name: z.string(), label: z.string() }),
  reach: z.enum(["all", "own"]),
  chart: z.enum(["number", "line", "bar", "table"]),
  columns: z.array(
    z.object({
      key: z.string(),
      role: z.enum(["group", "measure", "field", "currency"]),
      type: z.enum([...FIELD_TYPES, "currency"]),
      label: z.string().nullable(),
      operation: z.string().nullable(),
      grain: z.enum(REPORT_GRAINS).nullable(),
    }),
  ),
  rows: z.array(rowWire),
  previous: z.array(rowWire).nullable(),
  range: z.object({ from: z.string().nullable(), to: z.string().nullable() }),
  zone: z.string(),
  truncated: z.boolean(),
});

export const catalogWire = z
  .object({
    datasets: z.array(
      z.object({
        name: z.string(),
        label: z.string(),
        description: z.string(),
        reach: z.enum(["all", "own"]),
        date: z.string(),
        fields: z.array(
          z.object({
            name: z.string(),
            label: z.string(),
            type: z.enum(FIELD_TYPES),
            choices: z.array(z.object({ value: z.string(), label: z.string() })).nullable(),
            sensitive: z.boolean(),
          }),
        ),
      }),
    ),
    ai: z.boolean(),
    time_zone: z.string(),
    limits: z.object({ rows: z.number(), export_rows: z.number(), widgets: z.number() }),
  })
  .transform((wire): ReportCatalog => ({
    datasets: wire.datasets,
    ai: wire.ai,
    zone: wire.time_zone,
    limits: {
      rows: wire.limits.rows,
      exportRows: wire.limits.export_rows,
      widgets: wire.limits.widgets,
    },
  }));

export const resultsWire = z.object({
  items: z.array(
    z.object({
      id: z.string(),
      result: resultWire.nullable(),
      problem: z.enum(WIDGET_PROBLEMS).nullable(),
    }),
  ),
});

export const draftWire = z.object({
  result: resultWire.nullable(),
  reason: z.enum(["not_in_data", "not_understood"]).nullable(),
});

const boardWire = z.object({
  id: z.string(),
  origin: z.enum(DASHBOARD_ORIGINS),
  title: z.string(),
  description: z.string(),
  can_edit: z.boolean(),
  roles: z.array(z.string()).nullish(),
  shared_with_clients: z.boolean().nullish(),
});
type BoardWire = z.infer<typeof boardWire>;

export const boardOf = (wire: BoardWire, charts: number): DashboardRow => ({
  id: wire.id,
  origin: wire.origin,
  title: wire.title,
  description: wire.description,
  charts,
  canEdit: wire.can_edit,
  roles: wire.roles ?? null,
  sharedWithClients: wire.shared_with_clients === true,
});

export const listWire = z.object({
  dashboards: z.array(boardWire.extend({ charts: z.number() })),
  can_manage: z.boolean(),
  can_share: z.boolean(),
  roles: z.array(z.object({ code: z.string(), name: z.string() })),
  limits: z.object({ mine: z.number(), company: z.number(), widgets: z.number() }),
});

export const oneWire = boardWire.extend({
  widgets: z.array(
    z.object({
      id: z.string(),
      title: z.string(),
      size: z.enum(WIDGET_SIZES),
      query: queryWire,
    }),
  ),
});
