"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { CONVERSATION_ID, type ChatAttachment } from "../chat-rules";
import {
  addAttachment,
  createConversation,
  listAttachments,
  removeAttachment,
  saveAttachment,
} from "../dal/chat";
import { SOURCE_NAME_MAX } from "../sources-rules";

/**
 * The files attached to a conversation of mine (P7): list them, attach a PDF or Word file once its text was read
 * (a text file goes through the route `POST /ai/chat/attachments`), remove one, or move it to the sources of the space.
 * The backend decides again whose the conversation is and who may fill the sources.
 */

type Failed = { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
/** The reason the chat reads as "this conversation has all the files it may keep". */
const ATTACHMENTS_FULL = "attachments_full";
const INVALID: ErrorView = { kind: "refused" };

const conversationSchema = z.string().regex(CONVERSATION_ID);
const idSchema = z.number().int().positive();
const nameSchema = z.string().trim().min(1).max(SOURCE_NAME_MAX);

/** The attachments live in the sources (module rag): only who may ask the AI attaches. */
async function attacher() {
  const access = await requireContext();
  const { context } = access;
  return hasModule(context, "ai") && hasModule(context, "rag") && can(context, "ai.create")
    ? access
    : null;
}

/** The attachments of one of my conversations, with their state (the chat asks again while one is being read). */
export async function attachmentsAction(
  conversationId: unknown,
): Promise<{ ok: true; attachments: ChatAttachment[] } | Failed> {
  const access = await attacher();
  if (access === null) return { view: FORBIDDEN };
  const id = conversationSchema.safeParse(conversationId);
  if (!id.success) return { view: INVALID };
  const result = await listAttachments(access.session, id.data);
  return result.ok ? { ok: true, attachments: result.value } : { view: errorViewOf(result.error) };
}

/**
 * Attaches the read text of a PDF or a Word file. Without a conversation yet, a new one is made, named after the file
 * (a chat that starts with a file).
 */
export async function attachExtractedAction(
  conversationId: unknown,
  extractionId: unknown,
  name: unknown,
): Promise<{ ok: true; conversationId: string; attachment: ChatAttachment } | Failed> {
  const access = await attacher();
  if (access === null) return { view: FORBIDDEN };
  const given = conversationSchema.nullable().safeParse(conversationId);
  const extraction = idSchema.safeParse(extractionId);
  const title = nameSchema.safeParse(name);
  if (!given.success || !extraction.success || !title.success) return { view: INVALID };
  let id = given.data;
  if (id === null) {
    const made = await createConversation(access.session, title.data);
    if (!made.ok) return { view: errorViewOf(made.error) };
    id = made.value.id;
  }
  const added = await addAttachment(access.session, id, {
    extractionId: extraction.data,
    name: title.data,
  });
  if (added.ok) return { ok: true, conversationId: id, attachment: added.value };
  // 409: the conversation keeps the most attachments it may (AI.CHAT.MAX_ATTACHMENTS)
  const full = added.error.kind === "http" && added.error.status === 409;
  return { view: full ? { kind: "refused", reason: ATTACHMENTS_FULL } : errorViewOf(added.error) };
}

/** Removes an attachment for good. */
export async function removeAttachmentAction(
  conversationId: unknown,
  attachmentId: unknown,
): Promise<{ ok: true } | Failed> {
  const access = await attacher();
  if (access === null) return { view: FORBIDDEN };
  const id = conversationSchema.safeParse(conversationId);
  const attachment = idSchema.safeParse(attachmentId);
  if (!id.success || !attachment.success) return { view: INVALID };
  const result = await removeAttachment(access.session, id.data, attachment.data);
  return result.ok ? { ok: true } : { view: errorViewOf(result.error) };
}

/** "Save in the sources": the attachment leaves the conversation and becomes a source of the whole space. */
export async function saveAttachmentAction(
  conversationId: unknown,
  attachmentId: unknown,
): Promise<{ ok: true } | Failed> {
  const access = await attacher();
  if (access === null) return { view: FORBIDDEN };
  const id = conversationSchema.safeParse(conversationId);
  const attachment = idSchema.safeParse(attachmentId);
  if (!id.success || !attachment.success) return { view: INVALID };
  const result = await saveAttachment(access.session, id.data, attachment.data);
  if (!result.ok) return { view: errorViewOf(result.error) };
  // No revalidation: the chat calls it, and a revalidation draws again the page the person is on. A new chat that just
  // took its address is another page then, so the chat would start over. The Sources page is read fresh on every visit.
  return { ok: true };
}
