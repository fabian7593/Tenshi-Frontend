"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import type { SessionData } from "@/lib/session/payload";
import { deleteTask, saveTask } from "@/features/ai/server";
import { requireContext } from "@/features/auth/server";
import { maySchedule } from "../access";
import { deleteSchedule, getRuns, runSchedule, saveSchedule, turnSchedule } from "../dal/schedules";
import { FILES, FREQUENCIES, KINDS, SCHEDULE_ID, titleFrom, type RunView } from "../rules";

/** What an action answers: its value, or why not. */
export type Answer<T = null> = { ok: true; value: T } | { ok?: false; view: ErrorView };

const FORBIDDEN = { view: { kind: "forbidden" } } as const;
const INVALID = { view: { kind: "refused" } } as const;

const text = (max: number) => z.string().min(1).max(max);
const bodySchema = z
  .object({
    kind: z.enum(KINDS),
    target_id: text(120),
    options: z
      .object({
        values: z.record(text(120), z.string().max(20_000)),
        tier: text(60),
        period: text(40),
        from: text(10),
        to: text(10),
        file: z.enum(FILES),
      })
      .partial()
      .strict(),
    frequency: z.enum(FREQUENCIES),
    days: z.array(z.number().int().min(1).max(31)).max(7),
    time: text(5),
    time_zone: text(64),
    max_credits: z.number().int().min(1).nullable(),
    email: z.boolean(),
  })
  .strict();
const writtenSchema = z
  .object({
    text: z.string().trim().min(1).max(50_000),
    uses: z
      .object({ sources: z.boolean(), general: z.boolean(), web: z.boolean(), app: z.boolean() })
      .partial()
      .strict()
      .nullable(),
  })
  .strict();
const idOf = (id: unknown): string | null =>
  typeof id === "string" && SCHEDULE_ID.test(id) ? id : null;

type Failure = Parameters<typeof errorViewOf>[0];

/** Runs [work] with the session of who may schedule. */
async function asMe<T>(
  work: (session: SessionData) => Promise<{ ok: true; value: T } | { ok: false; error: Failure }>,
): Promise<Answer<T>> {
  const { session, context } = await requireContext();
  if (!maySchedule(context)) return FORBIDDEN;
  const result = await work(session);
  return result.ok ? { ok: true, value: result.value } : { view: errorViewOf(result.error) };
}

/** Keeps a schedule, a new one ([id] null) or the whole one again, and answers its id. */
export async function saveScheduleAction(id: unknown, body: unknown): Promise<Answer<string>> {
  const parsed = bodySchema.safeParse(body);
  const which = id === null ? null : idOf(id);
  if (!parsed.success || (id !== null && which === null)) return INVALID;
  return asMe((session) => saveSchedule(session, which, parsed.data));
}

/**
 * Keeps a new schedule of something [written] in its window: the text becomes a task of the person (they find it in their
 * tasks, to change it), and the schedule runs that one. If the schedule is refused, its task is not left behind.
 */
export async function scheduleWrittenAction(
  body: unknown,
  written: unknown,
): Promise<Answer<string>> {
  const parsed = bodySchema.safeParse(body);
  const task = writtenSchema.safeParse(written);
  if (!parsed.success || !task.success) return INVALID;
  return asMe(async (session) => {
    const made = await saveTask(session, null, {
      scope: "person",
      title: titleFrom(task.data.text),
      description: "",
      text: task.data.text,
      uses: task.data.uses,
      roles: null,
      sharedWithClients: null,
    });
    if (!made.ok) return made;
    const saved = await saveSchedule(session, null, {
      ...parsed.data,
      kind: "task",
      target_id: made.value,
    });
    if (!saved.ok) await deleteTask(session, made.value);
    return saved;
  });
}

export async function turnScheduleAction(id: unknown, active: unknown): Promise<Answer> {
  const which = idOf(id);
  if (which === null || typeof active !== "boolean") return INVALID;
  return asMe((session) => turnSchedule(session, which, active));
}

export async function runScheduleAction(id: unknown): Promise<Answer> {
  const which = idOf(id);
  return which === null ? INVALID : asMe((session) => runSchedule(session, which));
}

export async function deleteScheduleAction(id: unknown): Promise<Answer> {
  const which = idOf(id);
  return which === null ? INVALID : asMe((session) => deleteSchedule(session, which));
}

export async function scheduleRunsAction(id: unknown): Promise<Answer<RunView[]>> {
  const which = idOf(id);
  return which === null ? INVALID : asMe((session) => getRuns(session, which));
}
