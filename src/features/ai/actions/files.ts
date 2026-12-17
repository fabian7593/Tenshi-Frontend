"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { CONVERSATION_ID } from "../chat-rules";
import { getFileText } from "../dal/files";
import type { FileText } from "../files-rules";

const schema = z.object({
  id: z.number().int().positive(),
  conversationId: z.string().regex(CONVERSATION_ID).nullable(),
});

/** What the AI reads of a source, or of an attachment of mine (the backend decides who reads it). */
export async function fileTextAction(
  given: unknown,
): Promise<{ ok: true; file: FileText } | { ok?: false; view: ErrorView }> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "rag")) return { view: { kind: "forbidden" } };
  const file = schema.safeParse(given);
  if (!file.success) return { view: { kind: "refused" } };
  const result = await getFileText(session, file.data);
  return result.ok ? { ok: true, file: result.value } : { view: errorViewOf(result.error) };
}
