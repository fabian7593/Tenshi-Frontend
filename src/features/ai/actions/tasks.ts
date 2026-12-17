"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { TASK_ID } from "../tasks-rules";
import { deleteTask, saveTask } from "../dal/tasks";

/** What saving or deleting a task answers: done, or why not. */
export type TaskState = { ok: true } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const draftSchema = z
  .object({
    scope: z.enum(["person", "space"]),
    title: z.string().trim().min(1).max(1000),
    description: z.string().trim().max(1000),
    text: z.string().trim().min(1).max(50_000),
    uses: z
      .object({ sources: z.boolean(), general: z.boolean(), web: z.boolean(), app: z.boolean() })
      .partial()
      .strict()
      .nullable(),
    roles: z.array(z.string().min(1).max(100)).min(1).max(50).nullable(),
    sharedWithClients: z.boolean().nullable(),
  })
  .strict();

/**
 * Step 5c: saves a task, a new one ([id] null) or one that is there. Its limits and who may write the ones of the company
 * are of the backend, which answers the field that is wrong.
 */
export async function saveTaskAction(id: unknown, draft: unknown): Promise<TaskState> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "ai") || !can(context, id === null ? "ai.create" : "ai.update"))
    return { view: FORBIDDEN };
  const parsed = draftSchema.safeParse(draft);
  if (!parsed.success) return { view: INVALID };
  if (id !== null && (typeof id !== "string" || !TASK_ID.test(id))) return { view: INVALID };
  const result = await saveTask(session, id, parsed.data);
  return result.ok ? { ok: true } : { view: errorViewOf(result.error) };
}

/** Deletes a task for good. */
export async function deleteTaskAction(id: unknown): Promise<TaskState> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "ai") || !can(context, "ai.delete")) return { view: FORBIDDEN };
  if (typeof id !== "string" || !TASK_ID.test(id)) return { view: INVALID };
  const result = await deleteTask(session, id);
  return result.ok ? { ok: true } : { view: errorViewOf(result.error) };
}
