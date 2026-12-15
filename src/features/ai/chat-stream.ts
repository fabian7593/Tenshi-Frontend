import "server-only";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { CONTEXT_FULL, CONVERSATION_ID, MESSAGE_MAX } from "./chat-rules";
import { WEB_FAILED } from "./knowledge-rules";
import { openChatStream, webFailed } from "./dal/chat";

/**
 * `POST /ai/chat/stream` of the web: the live answer of the chat goes through the web, so the token never reaches the
 * browser. The body of the backend (Server-Sent Events) is passed on as it comes; when the person presses "Stop" the
 * browser aborts its request, the web aborts its call and the backend keeps what was written (only that is charged).
 * A refusal answers JSON `{ view }` with its status; a `402` (no credits, or a cap used up) also leaves the note of the
 * sheet, written by the client of the API like for any other call.
 */

const tier = z.enum(["standard", "advanced"]);
/** 4c: what the question uses; only the kinds the person may choose are sent (a missing one takes its default). */
const use = z
  .object({ sources: z.boolean(), general: z.boolean(), web: z.boolean() })
  .partial()
  .strict()
  .default({});
const bodySchema = z.discriminatedUnion("regenerate", [
  z.object({
    regenerate: z.literal(false),
    message: z.string().trim().min(1).max(MESSAGE_MAX),
    conversationId: z.string().regex(CONVERSATION_ID).nullable(),
    tier,
    use,
  }),
  z.object({
    regenerate: z.literal(true),
    conversationId: z.string().regex(CONVERSATION_ID),
    tier,
    use,
  }),
]);

const refused = (status: number, view: ErrorView) =>
  Response.json({ view }, { status, headers: { "cache-control": "no-store" } });

export async function handleChatStream(request: Request): Promise<Response> {
  const { session, context } = await requireContext();
  if (!hasModule(context, "ai") || !can(context, "ai.create")) {
    return refused(403, { kind: "forbidden" });
  }
  let raw: unknown = null;
  try {
    raw = await request.json();
  } catch {
    raw = null;
  }
  const parsed = bodySchema.safeParse(raw);
  if (!parsed.success) return refused(400, { kind: "refused" });
  // The sources are the module rag: without it the question does not ask for them (the backend would refuse it)
  if (!hasModule(context, "rag")) delete parsed.data.use.sources;
  const result = await openChatStream(session, parsed.data, request.signal);
  if (!result.ok) {
    const status = result.error.kind === "http" ? result.error.status : 503;
    // 4b: the only 409 of the chat: the question does not fit in the room of the model, even after a summary
    if (status === 409) return refused(409, { kind: "refused", reason: CONTEXT_FULL });
    // 4c: the search of the web failed (a 503 the person can act on: ask again, or without the web)
    if (status === 503 && webFailed(result.error))
      return refused(503, { kind: "unavailable", reason: WEB_FAILED });
    return refused(status, errorViewOf(result.error));
  }
  return new Response(result.value, {
    headers: {
      "content-type": "text/event-stream; charset=utf-8",
      "cache-control": "no-cache, no-store, no-transform",
      "x-accel-buffering": "no",
    },
  });
}
