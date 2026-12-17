import { z } from "zod";
import {
  DAY,
  QUERY_MAX,
  REPORT_CHARTS,
  REPORT_FILTERS,
  WIDGET_ID,
  WIDGET_SIZES,
  periodOf,
  type ReportPeriod,
} from "./rules";

/** The shape of what the browser sends (an action, the route of the files); the backend checks each name of it. */

const name = z.string().min(1).max(100);
const day = z.string().regex(DAY);
const period = z.custom<ReportPeriod>((value) => periodOf(value) !== null);

export const querySchema = z
  .object({
    dataset: name,
    title: z.string().max(200),
    measures: z.array(name).max(QUERY_MAX.measures),
    groups: z.array(name).max(QUERY_MAX.groups),
    columns: z.array(name).max(QUERY_MAX.columns),
    filters: z
      .array(
        z
          .object({
            field: name,
            op: z.enum(REPORT_FILTERS),
            value: z
              .union([
                z.string().max(200),
                z.number(),
                z.boolean(),
                z.array(z.union([z.string().max(200), z.number()])).max(50),
              ])
              .nullable(),
          })
          .strict(),
      )
      .max(QUERY_MAX.filters),
    period,
    from: day.nullable(),
    to: day.nullable(),
    order: z
      .object({ by: name, dir: z.enum(["asc", "desc"]) })
      .strict()
      .nullable(),
    limit: z.number().int().min(1).max(100_000).nullable(),
    chart: z.enum(REPORT_CHARTS),
  })
  .strict();

export const periodSchema = z
  .object({ period, from: day.nullable(), to: day.nullable() })
  .strict()
  .nullable();

export const widgetSchema = z
  .object({
    id: z.string().regex(WIDGET_ID),
    title: z.string().trim().min(1).max(200),
    size: z.enum(WIDGET_SIZES),
    query: querySchema,
  })
  .strict();
