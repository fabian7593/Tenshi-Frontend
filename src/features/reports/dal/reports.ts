import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type {
  BoardPeriod,
  DashboardDraft,
  DashboardList,
  DashboardView,
  ExportFormat,
  ReportCatalog,
  ReportQuery,
  ReportResult,
  Widget,
  WidgetAnswer,
} from "../rules";
import {
  boardOf,
  catalogWire,
  draftWire,
  listWire,
  oneWire,
  resultsWire,
  resultWire,
} from "./wire";

/**
 * Step 6, the reports (backend 3.1.25). What a person may ask is their catalog; every query is checked again by the
 * backend, which forces their company and their own permissions on it.
 */

/** A dashboard waits for its slowest chart (REPORTS.TIMEOUT_SECONDS of the backend); a question, for the model. */
const QUERY_TIMEOUT_MS = 60_000;
const QUESTION_TIMEOUT_MS = 120_000;

const boardPath = (id: string) => `/reports/dashboards/${encodeURIComponent(id)}`;
const periodBody = (chosen: BoardPeriod | null) =>
  chosen === null
    ? {}
    : {
        period: chosen.period,
        ...(chosen.from === null ? {} : { from: chosen.from }),
        ...(chosen.to === null ? {} : { to: chosen.to }),
      };

/** `GET /reports/catalog`. */
export async function getCatalog(session: SessionData): Promise<Result<ReportCatalog, ApiError>> {
  const result = await tenshi().request({
    path: "/reports/catalog",
    accessToken: session.at,
    schema: envelope(catalogWire),
  });
  return result.ok ? ok(result.value.data) : result;
}

/** `GET /reports/dashboards`. */
export async function getDashboards(
  session: SessionData,
): Promise<Result<DashboardList, ApiError>> {
  const result = await tenshi().request({
    path: "/reports/dashboards",
    accessToken: session.at,
    schema: envelope(listWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    dashboards: wire.dashboards.map((item) => boardOf(item, item.charts)),
    canManage: wire.can_manage,
    canShare: wire.can_share,
    roles: wire.roles,
    limits: wire.limits,
  });
}

/** `GET /reports/dashboards/:id`, with its charts. */
export async function getDashboard(
  session: SessionData,
  id: string,
): Promise<Result<DashboardView, ApiError>> {
  const result = await tenshi().request({
    path: boardPath(id),
    accessToken: session.at,
    schema: envelope(oneWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({ ...boardOf(wire, wire.widgets.length), widgets: wire.widgets });
}

/** `POST /reports/results`: the charts of a dashboard at once; one that cannot be read says why. */
export async function getResults(
  session: SessionData,
  items: readonly Pick<Widget, "id" | "query">[],
  period: BoardPeriod | null,
): Promise<Result<WidgetAnswer[], ApiError>> {
  if (items.length === 0) return ok([]);
  const result = await tenshi().request({
    method: "POST",
    path: "/reports/results",
    accessToken: session.at,
    body: { items: items.map(({ id, query }) => ({ id, query })), ...periodBody(period) },
    timeoutMs: QUERY_TIMEOUT_MS,
    schema: envelope(resultsWire),
  });
  return result.ok ? ok(result.value.data.items) : result;
}

/** `POST /reports/query`: the answer of one query. */
export async function runQuery(
  session: SessionData,
  query: ReportQuery,
): Promise<Result<ReportResult, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/reports/query",
    accessToken: session.at,
    body: query,
    timeoutMs: QUERY_TIMEOUT_MS,
    schema: envelope(resultWire),
  });
  return result.ok ? ok(result.value.data) : result;
}

export type DraftAnswer = z.infer<typeof draftWire>;

/** `POST /reports/draft`: a question in words (and the query on the screen) as a query, already run. It spends credits. */
export async function draftQuery(
  session: SessionData,
  question: string,
  current: ReportQuery | null,
): Promise<Result<DraftAnswer, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/reports/draft",
    accessToken: session.at,
    body: { question, ...(current === null ? {} : { current }) },
    timeoutMs: QUESTION_TIMEOUT_MS,
    schema: envelope(draftWire),
  });
  return result.ok ? ok(result.value.data) : result;
}

/** `POST /reports/dashboards`, or `PUT /reports/dashboards/:id` (the whole dashboard again): its id. */
export async function saveDashboard(
  session: SessionData,
  id: string | null,
  draft: DashboardDraft,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    method: id === null ? "POST" : "PUT",
    path: id === null ? "/reports/dashboards" : boardPath(id),
    accessToken: session.at,
    body: {
      scope: draft.scope,
      title: draft.title,
      description: draft.description,
      widgets: draft.widgets,
      ...(draft.scope === "space" ? { roles: draft.roles } : {}),
      ...(draft.sharedWithClients === null ? {} : { shared_with_clients: draft.sharedWithClients }),
    },
    schema: envelope(z.object({ id: z.string() })),
  });
  return result.ok ? ok(result.value.data.id) : result;
}

/** `DELETE /reports/dashboards/:id`. */
export async function deleteDashboard(
  session: SessionData,
  id: string,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: boardPath(id),
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

/** A file of the reports, as the backend made it. */
export interface ReportFile {
  bytes: Uint8Array;
  contentType: string;
  disposition: string | null;
}

/** `POST /reports/export`: the bytes of a file. */
export async function exportReport(
  session: SessionData,
  file: {
    format: ExportFormat;
    title: string;
    items: readonly Pick<Widget, "id" | "title" | "query">[];
    period: BoardPeriod | null;
  },
): Promise<Result<ReportFile, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/reports/export",
    accessToken: session.at,
    body: {
      format: file.format,
      title: file.title,
      items: file.items.map(({ id, title, query }) => ({ id, title, query })),
      ...periodBody(file.period),
    },
    timeoutMs: QUERY_TIMEOUT_MS,
    binary: true,
  });
  return result.ok ? ok(result.value as ReportFile) : result;
}
