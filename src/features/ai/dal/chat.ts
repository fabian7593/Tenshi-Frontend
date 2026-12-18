import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  type ChatAttachment,
  type ChatSummary,
  type ConversationRow,
  type ConversationView,
} from "../chat-rules";
import { SAME_QUESTION, STILL_ANSWERING } from "../answering-rules";
import { WEB_FAILED, type KnowledgeChoice } from "../knowledge-rules";
import { pickBody } from "../pick-rules";
import { TASK_UNAVAILABLE } from "../tasks-rules";
import { runOf, runWire } from "./agents";
import { citesAttachments, messagesOf, messageWire } from "./chat-messages";
import { ownerName } from "./sharing";

/**
 * The chat of the AI (phase 3, step 3): my conversations, one conversation with its messages, renaming and deleting one,
 * "useful / not useful" of an answer, and the live answer (`POST /ai/chat` with `stream`, or "Another answer"). The
 * backend decides who may read, continue or vote; only the owner continues a conversation.
 */

const rowWire = z.object({
  id: z.string(),
  title: z.string(),
  updated_date: z.string(),
  answering: z.boolean().nullish(),
  shared_with: z.string().nullish(),
});

const summaryWire = z.object({
  text: z.string(),
  until_message_id: z.number().int(),
  credits: z.number().nullish(),
});

const conversationWire = rowWire.extend({
  read_only: z.boolean().nullish(),
  owner: z.object({ name: z.string().nullish() }).nullish(),
  messages: z.array(messageWire),
  summary: summaryWire.nullish(),
  runs: z.array(runWire).nullish(),
});

const summaryOf = (wire: z.infer<typeof summaryWire> | null | undefined): ChatSummary | null =>
  wire === null || wire === undefined
    ? null
    : { text: wire.text, untilMessageId: wire.until_message_id, credits: wire.credits ?? 0 };

const rowOf = (wire: z.infer<typeof rowWire>): ConversationRow => ({
  id: wire.id,
  title: wire.title,
  updatedAt: wire.updated_date,
  answering: wire.answering === true,
  ...(isShared(wire.shared_with) ? { shared: true } : {}),
});

const isShared = (audience: string | null | undefined) =>
  audience !== undefined && audience !== null && audience !== "none";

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
  const mine = wire.read_only !== true;
  const summary = summaryOf(wire.summary);
  const reader = {
    mine,
    attached:
      mine && citesAttachments(wire.messages)
        ? await attachedIds(session, conversationId)
        : new Set<string>(),
  };
  return ok({
    ...rowOf(wire),
    readOnly: !mine,
    owner: ownerName(wire.owner),
    messages: messagesOf(wire.messages, (wire.runs ?? []).map(runOf), reader),
    // What it cost is of who paid it
    summary: mine || summary === null ? summary : { ...summary, credits: 0 },
  });
}

/** The files attached to one of my conversations now (none when they cannot be read: no passage is shown then). */
async function attachedIds(
  session: SessionData,
  conversationId: string,
): Promise<ReadonlySet<string>> {
  const files = await listAttachments(session, conversationId);
  return new Set(files.ok ? files.value.map((file) => String(file.id)) : []);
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

/**
 * `POST /ai/conversations/{id}/stop`: the answer being written stops there and what was written is kept. `false`: nobody
 * writes one (it has just ended, or it has not begun).
 */
export async function stopAnswer(
  session: SessionData,
  conversationId: string,
): Promise<Result<boolean, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(conversationId)}/stop`,
    accessToken: session.at,
    schema: envelope(z.object({ stopped: z.boolean() })),
  });
  return result.ok ? ok(result.value.data.stopped) : result;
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

/** What is asked: a message, or a task with the values of its blanks (5c: the backend writes its question). */
export type ChatQuestion =
  | { message: string; task?: undefined }
  | { message?: undefined; task: { id: string; values: Record<string, string> } };

/**
 * A question of the chat, or "Another answer" to the last question of a conversation. [sources]: it also reads the
 * sources of the space (the attachments of the conversation are always read).
 */
export type ChatRequest =
  | ({
      regenerate: false;
      conversationId: string | null;
      /** The id of a new conversation, made by the screen (without [conversationId]). */
      newConversationId?: string | undefined;
      tier: string;
      use: Partial<KnowledgeChoice>;
    } & ChatQuestion)
  | { regenerate: true; conversationId: string; tier: string; use: Partial<KnowledgeChoice> };

const dataOf = (error: ApiError): Record<string, unknown> =>
  error.kind === "http"
    ? ((error.body as { data?: Record<string, unknown> | null } | null | undefined)?.data ?? {})
    : {};

/** 4c: the 503 of a search of the web that failed (`reason: "web_failed"`), not of the whole AI. */
export const webFailed = (error: ApiError): boolean => dataOf(error).reason === WEB_FAILED;

/** 5c: the 409 of a task that counts on something that is off here (`reason: "task_unavailable"`). */
export const taskUnavailable = (error: ApiError): boolean =>
  dataOf(error).reason === TASK_UNAVAILABLE;

/** 3.1.27: the 409 of a question that is being answered already, with the conversation that answers it. */
export function beingAnswered(error: ApiError): { reason: string; conversationId: string } | null {
  const { reason, conversation_id: id } = dataOf(error);
  return (reason === SAME_QUESTION || reason === STILL_ANSWERING) && typeof id === "string"
    ? { reason, conversationId: id }
    : null;
}

/**
 * How long the web waits for the first piece of a live answer: a local model may take a while to start, and near the
 * window the older messages are summarized first (4b), before the answer begins.
 */
const FIRST_PIECE_MS = 300_000;

/**
 * The live answer: `POST /ai/chat` with `stream`, or `POST /ai/conversations/{id}/regenerate`. The body is handed over
 * unread; [signal] closes it when the person leaves: the backend goes on and keeps the answer (3.1.27; `stopAnswer` is
 * the "Stop").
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
      ? { stream: true, ...pickBody(request.tier), ...request.use }
      : {
          ...(request.task === undefined ? { message: request.message } : { task: request.task }),
          stream: true,
          ...pickBody(request.tier),
          ...request.use,
          ...(request.conversationId !== null
            ? { conversation_id: request.conversationId }
            : request.newConversationId === undefined
              ? {}
              : { new_conversation_id: request.newConversationId }),
        },
    stream: true,
    timeoutMs: FIRST_PIECE_MS,
    signal,
  });
  return result.ok ? ok((result.value as { body: ReadableStream<Uint8Array> }).body) : result;
}

const attachmentWire = z.object({
  id: z.number().int(),
  source: z.string(),
  title: z.string().nullish(),
  status: z.string(),
  char_count: z.number().nullish(),
});

const ATTACHMENT_STATES = ["queued", "indexing", "indexed", "failed"] as const;

const attachmentOf = (wire: z.infer<typeof attachmentWire>): ChatAttachment => ({
  id: wire.id,
  name: wire.title ?? wire.source,
  status: ATTACHMENT_STATES.find((state) => state === wire.status) ?? "queued",
  chars: wire.char_count ?? 0,
});

/** `POST /ai/conversations { title }`: a new empty conversation of mine (a chat that starts with a file). */
export async function createConversation(
  session: SessionData,
  title: string,
): Promise<Result<ConversationRow, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/ai/conversations",
    accessToken: session.at,
    body: { title },
    schema: envelope(rowWire),
  });
  return result.ok ? ok(rowOf(result.value.data)) : result;
}

/** `GET /ai/conversations/{id}/attachments`: the files of one of my conversations, the newest first. */
export async function listAttachments(
  session: SessionData,
  conversationId: string,
): Promise<Result<ChatAttachment[], ApiError>> {
  const result = await tenshi().request({
    path: `${pathOf(conversationId)}/attachments`,
    accessToken: session.at,
    schema: envelope(z.array(attachmentWire)),
  });
  return result.ok ? ok(result.value.data.map(attachmentOf)) : result;
}

/**
 * `POST /ai/conversations/{id}/attachments`: a text file as it is, or a finished extraction of a PDF or a Word file.
 * It is read only in that conversation and never counts in the limits of the sources (`409` past the most a
 * conversation keeps).
 */
export async function addAttachment(
  session: SessionData,
  conversationId: string,
  file: { name: string; text: string } | { extractionId: number; name: string },
): Promise<Result<ChatAttachment, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(conversationId)}/attachments`,
    accessToken: session.at,
    body:
      "extractionId" in file
        ? { extraction_id: file.extractionId, title: file.name }
        : { source: file.name, text: file.text },
    schema: envelope(attachmentWire),
  });
  return result.ok ? ok(attachmentOf(result.value.data)) : result;
}

/** `DELETE /ai/conversations/{id}/attachments/{attachmentId}`: gone for good. */
export async function removeAttachment(
  session: SessionData,
  conversationId: string,
  attachmentId: number,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: `${pathOf(conversationId)}/attachments/${String(attachmentId)}`,
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}

/**
 * `POST /ai/conversations/{id}/attachments/{attachmentId}/save`: it moves to the sources of the space, inside the limits
 * of the plan (`402 rag_limit`) and, in a company, for who manages the sources (`403`).
 */
export async function saveAttachment(
  session: SessionData,
  conversationId: string,
  attachmentId: number,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(conversationId)}/attachments/${String(attachmentId)}/save`,
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}
