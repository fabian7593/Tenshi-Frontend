"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { changeJob } from "../dal/jobs";

/** What an action answers: done, or why not. */
export type Answer = { ok: true } | { ok?: false; view: ErrorView };

/** Retries a failed task, or cancels one that has not run yet (the super admin, `job.update`). */
export async function changeJobAction(id: unknown, action: unknown): Promise<Answer> {
  if (typeof id !== "number" || !Number.isSafeInteger(id) || id < 1)
    return { view: { kind: "refused" } };
  if (action !== "retry" && action !== "cancel") return { view: { kind: "refused" } };
  const { session, context } = await requireContext();
  if (!can(context, "job.update")) return { view: { kind: "forbidden" } };
  const result = await changeJob(session, id, action);
  if (!result.ok) return { view: errorViewOf(result.error) };
  revalidatePath("/platform/jobs");
  return { ok: true };
}
