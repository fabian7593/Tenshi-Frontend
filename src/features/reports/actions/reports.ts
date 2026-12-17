"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { requireContext } from "@/features/auth/server";
import { mayUseReports } from "../access";
import {
  deleteDashboard,
  draftQuery,
  getDashboard,
  getDashboards,
  runQuery,
  saveDashboard,
} from "../dal/reports";
import { querySchema, widgetSchema } from "../query-schema";
import {
  DASHBOARD_ID,
  DASHBOARD_MAX,
  draftOfDashboard,
  newWidgetId,
  type DashboardRow,
  type ReportResult,
} from "../rules";

type Refused = { ok?: false; view: ErrorView };
/** What an action answers: its value, or why not. */
export type Answer<T> = { ok: true; value: T } | Refused;
/** A question in words: the query already run, or why there is none. */
export type DraftState = {
  result: ReportResult | null;
  reason: "not_in_data" | "not_understood" | null;
};

const FORBIDDEN: Refused = { view: { kind: "forbidden" } };
const INVALID: Refused = { view: { kind: "refused" } };

const dashboardSchema = z
  .object({
    scope: z.enum(["person", "space"]),
    title: z.string().trim().min(1).max(200),
    description: z.string().trim().max(400),
    widgets: z.array(widgetSchema).max(100),
    roles: z.array(z.string().min(1).max(100)).min(1).max(50).nullable(),
    sharedWithClients: z.boolean().nullable(),
  })
  .strict();
const idOf = (id: unknown): string | null =>
  typeof id === "string" && DASHBOARD_ID.test(id) ? id : null;

/** The session of who may use the reports, or null. */
async function reader() {
  const { session, context } = await requireContext();
  return mayUseReports(context) ? session : null;
}

/** One query, run with the permissions of who asks (the card of the chat, a chart being made by hand). */
export async function runQueryAction(query: unknown): Promise<Answer<ReportResult>> {
  const session = await reader();
  if (session === null) return FORBIDDEN;
  const parsed = querySchema.safeParse(query);
  if (!parsed.success) return INVALID;
  const result = await runQuery(session, parsed.data);
  return result.ok ? { ok: true, value: result.value } : { view: errorViewOf(result.error) };
}

/** "What do you want to see?": the AI writes the query; with [current], it changes the one on the screen. */
export async function draftQueryAction(
  question: unknown,
  current: unknown,
): Promise<Answer<DraftState>> {
  const session = await reader();
  if (session === null) return FORBIDDEN;
  const parsed = z
    .object({
      question: z.string().trim().min(1).max(DASHBOARD_MAX.question),
      current: querySchema.nullable(),
    })
    .safeParse({ question, current });
  if (!parsed.success) return INVALID;
  const result = await draftQuery(session, parsed.data.question, parsed.data.current);
  return result.ok ? { ok: true, value: result.value } : { view: errorViewOf(result.error) };
}

/** Saves a dashboard, a new one ([id] null) or the whole one again: its id. */
export async function saveDashboardAction(id: unknown, draft: unknown): Promise<Answer<string>> {
  const session = await reader();
  if (session === null) return FORBIDDEN;
  const parsed = dashboardSchema.safeParse(draft);
  const which = id === null ? null : idOf(id);
  if (!parsed.success || (id !== null && which === null)) return INVALID;
  const result = await saveDashboard(session, which, parsed.data);
  return result.ok ? { ok: true, value: result.value } : { view: errorViewOf(result.error) };
}

/** Deletes a dashboard for good. */
export async function deleteDashboardAction(id: unknown): Promise<Answer<null>> {
  const session = await reader();
  if (session === null) return FORBIDDEN;
  const which = idOf(id);
  if (which === null) return INVALID;
  const result = await deleteDashboard(session, which);
  return result.ok ? { ok: true, value: null } : { view: errorViewOf(result.error) };
}

/** The dashboards where this person may add a chart (from the chat), and how many each one takes. */
export async function editableDashboardsAction(): Promise<
  Answer<{ dashboards: DashboardRow[]; widgets: number }>
> {
  const session = await reader();
  if (session === null) return FORBIDDEN;
  const result = await getDashboards(session);
  if (!result.ok) return { view: errorViewOf(result.error) };
  return {
    ok: true,
    value: {
      dashboards: result.value.dashboards.filter((board) => board.canEdit),
      widgets: result.value.limits.widgets,
    },
  };
}

/**
 * Adds a chart at the end of a dashboard ([id]), or in a new one of mine ([id] null, with its title): the id of the
 * dashboard. The charts it has are read here, so nothing another person added meanwhile is lost.
 */
export async function addChartAction(
  id: unknown,
  title: unknown,
  chart: unknown,
): Promise<Answer<string>> {
  const session = await reader();
  if (session === null) return FORBIDDEN;
  const parsed = widgetSchema.omit({ id: true }).safeParse(chart);
  if (!parsed.success) return INVALID;
  if (id === null) {
    const name = z.string().trim().min(1).max(200).safeParse(title);
    if (!name.success) return INVALID;
    return saveDashboardAction(null, {
      scope: "person",
      title: name.data,
      description: "",
      widgets: [{ id: newWidgetId([]), ...parsed.data }],
      roles: null,
      sharedWithClients: null,
    });
  }
  const which = idOf(id);
  if (which === null) return INVALID;
  const board = await getDashboard(session, which);
  if (!board.ok) return { view: errorViewOf(board.error) };
  const draft = draftOfDashboard(board.value);
  return saveDashboardAction(which, {
    ...draft,
    widgets: [...draft.widgets, { id: newWidgetId(draft.widgets), ...parsed.data }],
  });
}
