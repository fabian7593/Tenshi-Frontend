import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  MEMORY_MODES,
  MEMORY_SOURCES,
  type CompanyMemory,
  type MemoryItem,
  type MemoryView,
} from "../memory-rules";

/**
 * Phase 4 (spec 130, 5.9), the memory across conversations: `/ai/memory` (mine in the company entered: the list, the
 * switches, the limits), one memory, all of them, my switch, the switch of a chat, what an answer kept, and the switch of
 * the company. Every call answers 404 while the memory is off (the mode of the platform, or the chat off): the screens
 * then show nothing of it.
 */

const sourceWire = z.enum(MEMORY_SOURCES).catch("asked");
const modeWire = z.enum(MEMORY_MODES).catch("explicit");

const itemWire = z.object({
  id: z.number(),
  text: z.string(),
  source: sourceWire,
  created_date: z.string().nullish(),
  updated_date: z.string().nullish(),
});

const viewWire = z.object({
  mode: modeWire,
  active: z.boolean(),
  person: z.object({ enabled: z.boolean() }),
  company: z.object({ enabled: z.boolean(), can_edit: z.boolean() }).nullish(),
  chat: z.object({ conversation_id: z.string(), private: z.boolean() }).nullish(),
  limits: z.object({ max_items: z.number(), max_chars_per_item: z.number() }),
  items: z.array(itemWire),
});

const companyWire = z.object({ mode: modeWire, enabled: z.boolean(), can_edit: z.boolean() });

const answerWire = z.object({
  pending: z.boolean(),
  credits: z.number(),
  saved: z.array(z.object({ id: z.number(), text: z.string() })),
});

const itemOf = (wire: z.infer<typeof itemWire>): MemoryItem => ({
  id: wire.id,
  text: wire.text,
  source: wire.source,
  createdAt: wire.created_date ?? "",
  updatedAt: wire.updated_date ?? wire.created_date ?? "",
});

const viewOf = (wire: z.infer<typeof viewWire>): MemoryView => ({
  mode: wire.mode,
  active: wire.active,
  person: wire.person.enabled,
  company: wire.company ? { enabled: wire.company.enabled, canEdit: wire.company.can_edit } : null,
  chatPrivate: wire.chat ? wire.chat.private : null,
  limits: { maxItems: wire.limits.max_items, maxChars: wire.limits.max_chars_per_item },
  items: wire.items.map(itemOf),
});

/** A 404 of the memory: it is off here (the screens show nothing of it). */
export const isOff = (error: ApiError): boolean => error.kind === "http" && error.status === 404;

/** My memory in the company entered; with [conversationId], also whether that chat is private. */
export async function getMemory(
  session: SessionData,
  conversationId: string | null = null,
): Promise<Result<MemoryView, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/memory",
    ...(conversationId === null ? {} : { query: { conversation_id: conversationId } }),
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}

/** Keeps one short fact ("Remember this", or written in the list); the backend refuses a secret or a forbidden topic. */
export async function addMemory(
  session: SessionData,
  input: { text: string; conversationId: string | null; messageId: number | null },
): Promise<Result<MemoryItem, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/ai/memory",
    body: {
      text: input.text,
      ...(input.conversationId === null ? {} : { conversation_id: input.conversationId }),
      ...(input.messageId === null ? {} : { message_id: input.messageId }),
    },
    accessToken: session.at,
    schema: envelope(itemWire),
  });
  return result.ok ? ok(itemOf(result.value.data)) : result;
}

/** Changes the text of one of mine. */
export async function editMemory(
  session: SessionData,
  id: number,
  text: string,
): Promise<Result<MemoryItem, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: `/ai/memory/${String(id)}`,
    body: { text },
    accessToken: session.at,
    schema: envelope(itemWire),
  });
  return result.ok ? ok(itemOf(result.value.data)) : result;
}

/** Forgets one of mine (also the "Undo" of the chat). */
export async function deleteMemory(
  session: SessionData,
  id: number,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: `/ai/memory/${String(id)}`,
    accessToken: session.at,
    schema: envelope(z.unknown()),
  });
  return result.ok ? ok(null) : result;
}

/** Forgets every memory of mine in this company (the ones of my other companies stay). */
export async function deleteAllMemory(session: SessionData): Promise<Result<number, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: "/ai/memory",
    accessToken: session.at,
    schema: envelope(z.object({ deleted: z.number() })),
  });
  return result.ok ? ok(result.value.data.deleted) : result;
}

/** Turns my memory on or off (what is kept stays until I delete it). */
export async function setMyMemory(
  session: SessionData,
  enabled: boolean,
): Promise<Result<boolean, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/ai/memory/switch",
    body: { enabled },
    accessToken: session.at,
    schema: envelope(z.object({ enabled: z.boolean() })),
  });
  return result.ok ? ok(result.value.data.enabled) : result;
}

/** "Do not use the memory in this chat" (also a new one, by the id the chat made for it). */
export async function setChatPrivate(
  session: SessionData,
  conversationId: string,
  isPrivate: boolean,
): Promise<Result<boolean, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: `/ai/memory/chats/${encodeURIComponent(conversationId)}`,
    body: { private: isPrivate },
    accessToken: session.at,
    schema: envelope(z.object({ private: z.boolean() })),
  });
  return result.ok ? ok(result.value.data.private) : result;
}

/** What the memory kept from one of my answers, and whether the automatic mode still looks at it. */
export async function getAnswerMemory(
  session: SessionData,
  messageId: number,
): Promise<Result<z.infer<typeof answerWire>, ApiError>> {
  const result = await tenshi().request({
    path: `/ai/memory/answers/${String(messageId)}`,
    accessToken: session.at,
    schema: envelope(answerWire),
  });
  return result.ok ? ok(result.value.data) : result;
}

/** Whether the company lets its people use the memory (`ai.knowledge`). */
export async function getCompanyMemory(
  session: SessionData,
): Promise<Result<CompanyMemory, ApiError>> {
  const result = await tenshi().request({
    path: "/ai/memory/company",
    accessToken: session.at,
    schema: envelope(companyWire),
  });
  if (!result.ok) return result;
  const { mode, enabled, can_edit: canEdit } = result.value.data;
  return ok({ mode, enabled, canEdit });
}

/** Turns the memory on or off for the whole company (audited by the backend). */
export async function setCompanyMemory(
  session: SessionData,
  enabled: boolean,
): Promise<Result<CompanyMemory, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/ai/memory/company",
    body: { enabled },
    accessToken: session.at,
    schema: envelope(companyWire),
  });
  if (!result.ok) return result;
  const { mode, enabled: now, can_edit: canEdit } = result.value.data;
  return ok({ mode, enabled: now, canEdit });
}
