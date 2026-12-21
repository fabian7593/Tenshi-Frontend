import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import { kindOf, stateOf, type TaskFilter, type TaskKind, type TaskState } from "../rules";

/*
  The tasks (spec 130, d7): `GET /me/jobs` gives what the person started (in the company they are in now), in words;
  `GET /jobs` gives every job of the platform to the super admin, with who started it and where.
*/

export const PAGE_SIZE = 20;

const resultWire = z.record(z.string(), z.number()).nullish();
const linkWire = z.object({ kind: z.string(), id: z.union([z.number(), z.string()]) }).nullish();

const taskWire = z.object({
  id: z.number(),
  kind: z.string().nullish(),
  title: z.string().nullish(),
  state: z.string().nullish(),
  retrying: z.boolean().nullish(),
  reason: z.string().nullish(),
  result: resultWire,
  link: linkWire,
  created_date: z.string().nullish(),
  finished_at: z.string().nullish(),
});

const jobWire = taskWire.extend({
  type: z.string(),
  queue: z.string(),
  status: z.string(),
  attempts: z.number(),
  max_attempts: z.number(),
  last_error: z.string().nullish(),
  started_by: z.string().nullish(),
  organization: z.string().nullish(),
});

export interface TaskView {
  id: number;
  kind: TaskKind;
  title: string | null;
  state: TaskState;
  retrying: boolean;
  reason: string | null;
  result: { added: number | null; failed: number | null } | null;
  /** The import it made, when it has rows with errors to download. */
  importId: number | null;
  createdAt: string | null;
  finishedAt: string | null;
}

export interface JobView extends TaskView {
  type: string;
  queue: string;
  status: string;
  attempts: number;
  maxAttempts: number;
  lastError: string | null;
  startedBy: string | null;
  organization: string | null;
}

const taskOf = (row: z.output<typeof taskWire>): TaskView => ({
  id: row.id,
  kind: kindOf(row.kind),
  title: row.title ?? null,
  state: stateOf(row.state),
  retrying: row.retrying === true,
  reason: row.reason ?? null,
  result: row.result
    ? { added: row.result.added ?? null, failed: row.result.failed ?? null }
    : null,
  importId: row.link?.kind === "import" && typeof row.link.id === "number" ? row.link.id : null,
  createdAt: row.created_date ?? null,
  finishedAt: row.finished_at ?? null,
});

const queryOf = (filter: TaskFilter, page: number) => ({
  page,
  size: PAGE_SIZE,
  ...(filter === "all" ? {} : { state: filter }),
});

/** `GET /me/jobs`: the tasks the person started, the newest first. */
export async function listMyTasks(
  session: SessionData,
  filter: TaskFilter,
  page: number,
): Promise<Result<{ rows: TaskView[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/me/jobs",
    accessToken: session.at,
    query: queryOf(filter, page),
    schema: listEnvelope(taskWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map(taskOf);
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}

/** `GET /jobs`: every job of the platform (the super admin), the newest first. */
export async function listJobs(
  session: SessionData,
  filter: TaskFilter,
  page: number,
): Promise<Result<{ rows: JobView[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/jobs",
    accessToken: session.at,
    query: queryOf(filter, page),
    schema: listEnvelope(jobWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map((row) => ({
    ...taskOf(row),
    // A job of the system has no kind of its own: its type says what it is
    title: row.title ?? null,
    type: row.type,
    queue: row.queue,
    status: row.status,
    attempts: row.attempts,
    maxAttempts: row.max_attempts,
    lastError: row.last_error ?? null,
    startedBy: row.started_by ?? null,
    organization: row.organization ?? null,
  }));
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}

/** `POST /jobs/{id}/retry` or `/cancel` (the super admin). */
export async function changeJob(
  session: SessionData,
  id: number,
  action: "retry" | "cancel",
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `/jobs/${String(id)}/${action}`,
    accessToken: session.at,
    schema: envelope(z.unknown()),
  });
  return result.ok ? { ok: true, value: null } : result;
}
