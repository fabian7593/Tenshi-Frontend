"use server";

import { z } from "zod";
import { readSession } from "@/lib/session/server";
import { changeUpload, createTus, problemOf, uploadLimits } from "../dal/uploads";
import { partBytesOf, TUS_ID, type TrayProblem } from "../rules";

/** What the tray asks of the web: its value, or why not (in words the tray has a text for). */
export type UploadAnswer<T> =
  { ok: true; value: T } | { ok: false; problem: TrayProblem; maxBytes?: number };

const fileSchema = z
  .object({
    name: z.string().trim().min(1).max(300),
    size: z.number().int().min(1),
    type: z.string().max(200),
  })
  .strict();

/** A new upload of [file] (its name, size and type): the id to send its parts to, and how big each part is. */
export async function createUploadAction(
  file: unknown,
): Promise<UploadAnswer<{ id: string; partBytes: number }>> {
  const parsed = fileSchema.safeParse(file);
  const session = await readSession();
  if (!parsed.success || session === null) return { ok: false, problem: "failed" };
  const limits = await uploadLimits(session);
  if (!limits.ok) return { ok: false, problem: problemOf(limits.error) };
  // Said before a byte travels: the backend would refuse it at the end of the first part
  if (limits.value.maxFileBytes > 0 && parsed.data.size > limits.value.maxFileBytes)
    return { ok: false, problem: "too-big", maxBytes: limits.value.maxFileBytes };
  const created = await createTus(session, parsed.data);
  if (!created.ok) {
    const problem = problemOf(created.error);
    return problem === "too-big"
      ? { ok: false, problem, maxBytes: limits.value.maxFileBytes }
      : { ok: false, problem };
  }
  return {
    ok: true,
    value: { id: created.value, partBytes: partBytesOf(limits.value.chunkBytes) },
  };
}

/** Pauses, resumes or cancels an upload of the person; answers the bytes the server has (where it continues). */
export async function changeUploadAction(
  id: unknown,
  action: unknown,
): Promise<UploadAnswer<{ received: number }>> {
  const session = await readSession();
  if (
    session === null ||
    typeof id !== "string" ||
    !TUS_ID.test(id) ||
    (action !== "pause" && action !== "resume" && action !== "cancel")
  )
    return { ok: false, problem: "failed" };
  const result = await changeUpload(session, id, action);
  return result.ok
    ? { ok: true, value: { received: result.value.received } }
    : { ok: false, problem: problemOf(result.error) };
}
