import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  knowledgeOf,
  safeUrl,
  tokensOf,
  type ChatAttachment,
  type ChatCitation,
  type ChatMessage,
  type ChatSummary,
  type ConversationRow,
  type ConversationView,
} from "../chat-rules";
import { WEB_FAILED, type KnowledgeChoice } from "../knowledge-rules";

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
  from_agency: z.boolean().nullish(),
  attachment: z.boolean().nullish(),
  web: z.boolean().nullish(),
  url: z.string().nullish(),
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
  knowledge: z.array(z.string()).nullish(),
});

const summaryWire = z.object({
  text: z.string(),
  until_message_id: z.number().int(),
  credits: z.number().nullish(),
});

const conversationWire = rowWire.extend({
  read_only: z.boolean().nullish(),
  messages: z.array(messageWire),
  summary: summaryWire.nullish(),
});

const summaryOf = (wire: z.infer<typeof summaryWire> | null | undefined): ChatSummary | null =>
  wire === null || wire === undefined
    ? null
    : { text: wire.text, untilMessageId: wire.until_message_id, credits: wire.credits ?? 0 };

const citationOf = (wire: z.infer<typeof citationWire>): ChatCitation => ({
  n: wire.n,
  title: wire.title ?? null,
  source: wire.source ?? null,
  excerpt: wire.excerpt ?? null,
  fromAgency: wire.from_agency === true,
  attachment: wire.attachment === true,
  web: wire.web === true,
  url: wire.web === true ? safeUrl(wire.url) : null,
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
    knowledge: knowledgeOf(wire.knowledge),
    webCredits: 0,
    rulesCredits: 0,
    outOfBounds: null,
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
    summary: summaryOf(wire.summary),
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

/**
 * A question of the chat, or "Another answer" to the last question of a conversation. [sources]: it also reads the
 * sources of the space (the attachments of the conversation are always read).
 */
export type ChatRequest =
  | {
      regenerate: false;
      message: string;
      conversationId: string | null;
      tier: string;
      use: Partial<KnowledgeChoice>;
    }
  | { regenerate: true; conversationId: string; tier: string; use: Partial<KnowledgeChoice> };

/** 4c: the 503 of a search of the web that failed (`reason: "web_failed"`), not of the whole AI. */
export function webFailed(error: ApiError): boolean {
  if (error.kind !== "http") return false;
  const body = error.body as { data?: { reason?: unknown } } | null | undefined;
  return body?.data?.reason === WEB_FAILED;
}

/**
 * How long the web waits for the first piece of a live answer: a local model may take a while to start, and near the
 * window the older messages are summarized first (4b), before the answer begins.
 */
const FIRST_PIECE_MS = 300_000;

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
      ? { stream: true, tier: request.tier, ...request.use }
      : {
          message: request.message,
          stream: true,
          tier: request.tier,
          ...request.use,
          ...(request.conversationId === null ? {} : { conversation_id: request.conversationId }),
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
