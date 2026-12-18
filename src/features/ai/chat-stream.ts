import "server-only";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { CONTEXT_FULL, CONVERSATION_ID, MESSAGE_MAX } from "./chat-rules";
import { WEB_FAILED } from "./knowledge-rules";
import { PICK } from "./pick-rules";
import { beingAnswered, openChatStream, taskUnavailable, webFailed } from "./dal/chat";
import { TASK_ID, TASK_UNAVAILABLE } from "./tasks-rules";

/**
 * `POST /ai/chat/stream` of the web: the live answer of the chat goes through the web, so the token never reaches the
 * browser. The body of the backend (Server-Sent Events) is passed on as it comes. 3.1.27: when the person leaves, the
 * web closes its call and the backend goes on and keeps the answer; "Stop" is an action of its own (`stopAnswerAction`).
 * A refusal answers JSON `{ view }` with its status; a `402` (no credits, or a cap used up) also leaves the note of the
 * sheet, written by the client of the API like for any other call.
 */

const tier = z.string().regex(PICK);
/** 4c: what the question uses; only the kinds the person may choose are sent (a missing one takes its default). */
const use = z
  .object({ sources: z.boolean(), general: z.boolean(), web: z.boolean(), app: z.boolean() })
  .partial()
  .strict()
  .default({});
const asked = {
  regenerate: z.literal(false),
  conversationId: z.string().regex(CONVERSATION_ID).nullable(),
  /** 3.1.27: the id of a new conversation, made by the screen. */
  newConversationId: z.uuid().optional(),
  tier,
  use,
};
const bodySchema = z.union([
  z.object({ ...asked, message: z.string().trim().min(1).max(MESSAGE_MAX) }).strict(),
  // 5c: a task with the values of its blanks; the backend writes the question
  z
    .object({
      ...asked,
      task: z
        .object({
          id: z.string().regex(TASK_ID),
          values: z.record(z.string().max(100), z.string().max(MESSAGE_MAX)),
        })
        .strict(),
    })
    .strict(),
  z
    .object({
      regenerate: z.literal(true),
      conversationId: z.string().regex(CONVERSATION_ID),
      tier,
      use,
    })
    .strict(),
]);

const refused = (status: number, view: ErrorView, conversationId?: string) =>
  Response.json({ view, conversationId }, { status, headers: { "cache-control": "no-store" } });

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
    if (status === 409 && taskUnavailable(result.error))
      return refused(409, { kind: "refused", reason: TASK_UNAVAILABLE });
    // 3.1.27: it is being answered already (the person left and came back, or another tab)
    const answering = status === 409 ? beingAnswered(result.error) : null;
    if (answering !== null)
      return refused(409, { kind: "refused", reason: answering.reason }, answering.conversationId);
    // 4b: the question does not fit in the room of the model, even after a summary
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
