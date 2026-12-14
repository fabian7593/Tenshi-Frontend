import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  tokensOf,
  type ChatCitation,
  type ChatMessage,
  type ConversationRow,
  type ConversationView,
} from "../chat-rules";

/**
 * The chat of the AI (phase 3, step 3): my conversations, one conversation with its messages, renaming and deleting one,
 * "useful / not useful" of an answer, and the live answer (`POST /ai/chat` with `stream`, or "Another answer"). The
 * backend decides who may read, continue or vote; only the owner continues a conversation.
 */

const citationWire = z.object({
  n: z.number().int(),
  title: z.string().nullish(),
  source: z.string().nullish(),
  excerpt: z.string().nullish(),
});

const rowWire = z.object({ id: z.string(), title: z.string(), updated_date: z.string() });

const messageWire = z.object({
  id: z.union([z.number(), z.string()]),
  role: z.string(),
  kind: z.string(),
  content: z.string(),
  credits: z.number().nullish(),
  usage: z
    .object({ input_tokens: z.number().nullish(), output_tokens: z.number().nullish() })
    .nullish(),
  citations: z.array(citationWire).nullish(),
  feedback: z.object({ useful: z.boolean(), reason: z.string().nullish() }).nullish(),
});

const conversationWire = rowWire.extend({
  read_only: z.boolean().nullish(),
  messages: z.array(messageWire),
});

const citationOf = (wire: z.infer<typeof citationWire>): ChatCitation => ({
  n: wire.n,
  title: wire.title ?? null,
  source: wire.source ?? null,
  excerpt: wire.excerpt ?? null,
});

/** The messages of the chat (questions and answers, also a stopped one); the moments of a run of agents are step 6. */
function messageOf(wire: z.infer<typeof messageWire>): ChatMessage | null {
  if (wire.role !== "user" && wire.role !== "assistant") return null;
  if (wire.kind !== "message" && wire.kind !== "stopped") return null;
  const id = Number(wire.id);
  return {
    id: Number.isSafeInteger(id) ? id : null,
    role: wire.role,
    kind: wire.kind,
    content: wire.content,
    credits: wire.credits ?? 0,
    tokens: wire.role === "assistant" ? tokensOf(wire.usage) : null,
    citations: (wire.citations ?? []).map(citationOf),
    feedback:
      wire.feedback === null || wire.feedback === undefined
        ? null
        : { useful: wire.feedback.useful, reason: wire.feedback.reason ?? null },
  };
}

const rowOf = (wire: z.infer<typeof rowWire>): ConversationRow => ({
  id: wire.id,
  title: wire.title,
  updatedAt: wire.updated_date,
});

const pathOf = (conversationId: string) =>
  `/ai/conversations/${encodeURIComponent(conversationId)}`;

/** `GET /ai/conversations`: my conversations, the last used first. */
export async function listConversations(
  session: SessionData,
  size = 50,
): Promise<Result<ConversationRow[], ApiError>> {
  const result = await tenshi().request({
    path: "/ai/conversations",
    query: { page: 1, size },
    accessToken: session.at,
    schema: listEnvelope(rowWire),
  });
  return result.ok ? ok(result.value.data.map(rowOf)) : result;
}

/** `GET /ai/conversations/{id}`: one conversation with its messages (404 when it is not mine nor shared with me). */
export async function getConversation(
  session: SessionData,
  conversationId: string,
): Promise<Result<ConversationView, ApiError>> {
  const result = await tenshi().request({
    path: pathOf(conversationId),
    accessToken: session.at,
    schema: envelope(conversationWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    ...rowOf(wire),
    readOnly: wire.read_only === true,
    messages: wire.messages.map(messageOf).filter((item): item is ChatMessage => item !== null),
  });
}

/** `PATCH /ai/conversations/{id}`: a new title. */
export async function renameConversation(
  session: SessionData,
  conversationId: string,
  title: string,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "PATCH",
    path: pathOf(conversationId),
    accessToken: session.at,
    body: { title },
  });
  return result.ok ? ok(null) : result;
}

/** `DELETE /ai/conversations/{id}`: gone for good, with its messages. */
export async function deleteConversation(
  session: SessionData,
  conversationId: string,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: pathOf(conversationId),
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

/** What a person says of an answer; `null` takes the vote back. */
export type FeedbackBody = { useful: boolean; reason?: string; comment?: string } | null;

/** `PUT` (or `DELETE`) `/ai/conversations/{id}/messages/{messageId}/feedback`. */
export async function saveFeedback(
  session: SessionData,
  conversationId: string,
  messageId: number,
  body: FeedbackBody,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: body === null ? "DELETE" : "PUT",
    path: `${pathOf(conversationId)}/messages/${String(messageId)}/feedback`,
    accessToken: session.at,
    ...(body === null ? {} : { body }),
  });
  return result.ok ? ok(null) : result;
}

const optionsWire = z.object({ reasons: z.array(z.string()), max_comment_chars: z.number().int() });

/** `GET /ai/feedback/options`: the reasons of a "not useful" and the longest comment. */
export async function getFeedbackOptions(
  session: SessionData,
): Promise<Result<{ reasons: string[]; maxComment: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/feedback/options",
    accessToken: session.at,
    schema: envelope(optionsWire),
  });
  return result.ok
    ? ok({
        reasons: result.value.data.reasons,
        maxComment: result.value.data.max_comment_chars,
      })
    : result;
}

/** A question of the chat, or "Another answer" to the last question of a conversation. */
export type ChatRequest =
  | { regenerate: false; message: string; conversationId: string | null; tier: string }
  | { regenerate: true; conversationId: string; tier: string };

/** How long the web waits for the first piece of a live answer (a local model may take a while to start). */
const FIRST_PIECE_MS = 120_000;

/**
 * The live answer: `POST /ai/chat` with `stream`, or `POST /ai/conversations/{id}/regenerate`. The body is handed over
 * unread; [signal] is the "Stop" of the person: closing it stops the model, and the backend keeps what was written.
 */
export async function openChatStream(
  session: SessionData,
  request: ChatRequest,
  signal: AbortSignal,
): Promise<Result<ReadableStream<Uint8Array>, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: request.regenerate ? `${pathOf(request.conversationId)}/regenerate` : "/ai/chat",
    accessToken: session.at,
    body: request.regenerate
      ? { stream: true, tier: request.tier }
      : {
          message: request.message,
          stream: true,
          tier: request.tier,
          ...(request.conversationId === null ? {} : { conversation_id: request.conversationId }),
        },
    stream: true,
    timeoutMs: FIRST_PIECE_MS,
    signal,
  });
  return result.ok ? ok((result.value as { body: ReadableStream<Uint8Array> }).body) : result;
}
