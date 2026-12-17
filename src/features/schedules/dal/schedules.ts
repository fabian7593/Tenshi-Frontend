import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  FILES,
  FREQUENCIES,
  RUN_REASONS,
  RUN_STATUSES,
  pageLink,
  type RunView,
  type ScheduleBody,
  type SchedulesView,
  type ScheduleView,
} from "../rules";

/**
 * Step 6b, what each person scheduled (backend 3.1.26, module `schedules`). The backend only answers the ones of who
 * asks, in the company they entered, and checks again what each one opens when it is saved and when it runs.
 */

const runWire = z.object({
  id: z.string(),
  status: z.enum(RUN_STATUSES),
  reason: z.string().nullish(),
  link: z.string().nullish(),
  credits: z.number(),
  by_hand: z.boolean(),
  created_date: z.string(),
});

const scheduleWire = z.object({
  id: z.string(),
  kind: z.string(),
  target_id: z.string(),
  title: z.string(),
  options: z
    .object({
      values: z.record(z.string(), z.string()).nullish(),
      tier: z.string().nullish(),
      period: z.string().nullish(),
      from: z.string().nullish(),
      to: z.string().nullish(),
      file: z.enum(FILES).nullish(),
    })
    .catch({}),
  frequency: z.enum(FREQUENCIES),
  days: z.array(z.number()),
  time: z.string(),
  time_zone: z.string(),
  max_credits: z.number().nullish(),
  email: z.boolean(),
  active: z.boolean(),
  off_reason: z.string().nullish(),
  next_run_at: z.string().nullish(),
  last: runWire.nullish(),
});

const viewWire = z.object({
  schedules: z.array(scheduleWire),
  kinds: z.array(z.object({ kind: z.string(), spends: z.boolean(), files: z.array(z.string()) })),
  limits: z.object({ mine: z.number(), default_credits: z.number(), max_credits: z.number() }),
});

const runOf = (wire: z.infer<typeof runWire>): RunView => ({
  id: wire.id,
  status: wire.status,
  reason:
    wire.reason == null ? null : (RUN_REASONS.find((name) => name === wire.reason) ?? "failed"),
  link: pageLink(wire.link),
  credits: wire.credits,
  byHand: wire.by_hand,
  at: wire.created_date,
});

const scheduleOf = (wire: z.infer<typeof scheduleWire>): ScheduleView => ({
  id: wire.id,
  kind: wire.kind,
  targetId: wire.target_id,
  title: wire.title,
  options: {
    values: wire.options.values ?? {},
    tier: wire.options.tier ?? null,
    period: wire.options.period ?? null,
    from: wire.options.from ?? null,
    to: wire.options.to ?? null,
    file: wire.options.file ?? null,
  },
  frequency: wire.frequency,
  days: wire.days,
  time: wire.time,
  timeZone: wire.time_zone,
  maxCredits: wire.max_credits ?? null,
  email: wire.email,
  active: wire.active,
  offReason:
    wire.off_reason == null ? null : wire.off_reason === "no_access" ? "no_access" : "failures",
  nextRunAt: wire.next_run_at ?? null,
  last: wire.last == null ? null : runOf(wire.last),
});

const pathOf = (id: string) => `/schedules/${encodeURIComponent(id)}`;

/** `GET /schedules`. */
export async function getSchedules(session: SessionData): Promise<Result<SchedulesView, ApiError>> {
  const result = await tenshi().request({
    path: "/schedules",
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    schedules: wire.schedules.map(scheduleOf),
    kinds: wire.kinds.map((item) => ({
      ...item,
      files: FILES.filter((file) => item.files.includes(file)),
    })),
    limits: {
      mine: wire.limits.mine,
      defaultCredits: wire.limits.default_credits,
      maxCredits: wire.limits.max_credits,
    },
  });
}

/** `POST /schedules`, or `PUT /schedules/:id` (the whole schedule again): its id. */
export async function saveSchedule(
  session: SessionData,
  id: string | null,
  body: ScheduleBody,
): Promise<Result<string, ApiError>> {
  const result = await tenshi().request({
    method: id === null ? "POST" : "PUT",
    path: id === null ? "/schedules" : pathOf(id),
    accessToken: session.at,
    body,
    schema: envelope(z.object({ id: z.string() })),
  });
  return result.ok ? ok(result.value.data.id) : result;
}

/** `PUT /schedules/:id/active`. */
export async function turnSchedule(
  session: SessionData,
  id: string,
  active: boolean,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: `${pathOf(id)}/active`,
    accessToken: session.at,
    body: { active },
  });
  return result.ok ? ok(null) : result;
}

/** `POST /schedules/:id/run`: one time now; the queue does it. */
export async function runSchedule(
  session: SessionData,
  id: string,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(id)}/run`,
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

/** `DELETE /schedules/:id`, with its history. */
export async function deleteSchedule(
  session: SessionData,
  id: string,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: pathOf(id),
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

/** `GET /schedules/:id/runs`: its last times, the newest first. */
export async function getRuns(
  session: SessionData,
  id: string,
): Promise<Result<RunView[], ApiError>> {
  const result = await tenshi().request({
    path: `${pathOf(id)}/runs`,
    accessToken: session.at,
    schema: envelope(z.object({ runs: z.array(runWire) })),
  });
  return result.ok ? ok(result.value.data.runs.map(runOf)) : result;
}
