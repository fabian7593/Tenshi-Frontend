"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import {
  addMemory,
  deleteAllMemory,
  deleteMemory,
  editMemory,
  getAnswerMemory,
  isOff,
  setChatPrivate,
  setCompanyMemory,
  setMyMemory,
} from "./dal/memory";
import {
  COMPANY_MEMORY_PERMISSION,
  CONVERSATION,
  MEMORY_HREF,
  MEMORY_PERMISSION,
  type CompanyMemory,
  type MemoryItem,
} from "./memory-rules";

/** What a change answers: its result, or why not (`view.reason` says which rule of the memory refused it). */
export type MemoryState<T> = { ok: true; value: T } | { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };
/** The memory is off here: the screen shows nothing of it any more. */
const OFF: ErrorView = { kind: "notFound", reason: "memory_off" };

/** A long text is refused by the backend with its reason; the web only keeps a request from being absurd. */
const text = z.string().trim().min(1).max(2000);
const id = z.number().int().positive();
const conversationId = z.string().regex(CONVERSATION);

/** Only who may keep a memory, with the module of the AI. */
async function mine(permission = MEMORY_PERMISSION) {
  const access = await requireContext();
  return hasModule(access.context, "ai") && can(access.context, permission) ? access : null;
}

const failed = (error: Parameters<typeof errorViewOf>[0]): { view: ErrorView } => ({
  view: isOff(error) ? OFF : errorViewOf(error),
});

/** Keeps one fact: "Remember this" on a message of the chat, or "Add" in the list. */
export async function addMemoryAction(input: unknown): Promise<MemoryState<MemoryItem>> {
  const access = await mine();
  if (access === null) return { view: FORBIDDEN };
  const parsed = z
    .object({
      text,
      conversationId: conversationId.nullable(),
      messageId: id.nullable(),
    })
    .safeParse(input);
  if (!parsed.success) return { view: INVALID };
  const result = await addMemory(access.session, parsed.data);
  if (!result.ok) return failed(result.error);
  // No revalidation here: the chat calls it ("Remember this"), and a revalidation draws again the page the person is
  // on. A new chat that just took its address is another page then, so the chat would start over, with what was being
  // written or answered. The Memory page keeps its own list, and it is read fresh on every visit.
  return { ok: true, value: result.value };
}

/** Changes the text of one of mine. */
export async function editMemoryAction(input: unknown): Promise<MemoryState<MemoryItem>> {
  const access = await mine();
  if (access === null) return { view: FORBIDDEN };
  const parsed = z.object({ id, text }).safeParse(input);
  if (!parsed.success) return { view: INVALID };
  const result = await editMemory(access.session, parsed.data.id, parsed.data.text);
  if (!result.ok) return failed(result.error);
  revalidatePath(MEMORY_HREF);
  return { ok: true, value: result.value };
}

/** Forgets one of mine: the trash of the list, and the "Undo" of the chat. */
export async function deleteMemoryAction(memoryId: unknown): Promise<MemoryState<null>> {
  const access = await mine();
  if (access === null) return { view: FORBIDDEN };
  const parsed = id.safeParse(memoryId);
  if (!parsed.success) return { view: INVALID };
  const result = await deleteMemory(access.session, parsed.data);
  if (!result.ok) return failed(result.error);
  // No revalidation: the "Undo" of the chat calls it too (see addMemoryAction)
  return { ok: true, value: null };
}

/** Forgets everything the AI remembers about me in this company. */
export async function deleteAllMemoryAction(): Promise<MemoryState<number>> {
  const access = await mine();
  if (access === null) return { view: FORBIDDEN };
  const result = await deleteAllMemory(access.session);
  if (!result.ok) return failed(result.error);
  revalidatePath(MEMORY_HREF);
  return { ok: true, value: result.value };
}

/** My switch: the AI remembers things about me, or not. */
export async function setMyMemoryAction(enabled: unknown): Promise<MemoryState<boolean>> {
  const access = await mine();
  if (access === null) return { view: FORBIDDEN };
  const parsed = z.boolean().safeParse(enabled);
  if (!parsed.success) return { view: INVALID };
  const result = await setMyMemory(access.session, parsed.data);
  if (!result.ok) return failed(result.error);
  revalidatePath(MEMORY_HREF);
  return { ok: true, value: result.value };
}

/** "Do not use the memory in this chat": also for a new chat, by the id the chat made for it before its question. */
export async function setChatPrivateAction(input: unknown): Promise<MemoryState<boolean>> {
  const access = await mine();
  if (access === null) return { view: FORBIDDEN };
  const parsed = z.object({ conversationId, private: z.boolean() }).safeParse(input);
  if (!parsed.success) return { view: INVALID };
  const result = await setChatPrivate(
    access.session,
    parsed.data.conversationId,
    parsed.data.private,
  );
  if (!result.ok) return failed(result.error);
  return { ok: true, value: result.value };
}

/** What the automatic mode kept from one answer, asked until it is done. */
export async function answerMemoryAction(
  messageId: unknown,
): Promise<
  MemoryState<{ pending: boolean; credits: number; saved: { id: number; text: string }[] }>
> {
  const access = await mine();
  if (access === null) return { view: FORBIDDEN };
  const parsed = id.safeParse(messageId);
  if (!parsed.success) return { view: INVALID };
  const result = await getAnswerMemory(access.session, parsed.data);
  if (!result.ok) return failed(result.error);
  return { ok: true, value: result.value };
}

/** The switch of the whole company (`ai.knowledge`; the backend checks it again and audits it). */
export async function setCompanyMemoryAction(
  enabled: unknown,
): Promise<MemoryState<CompanyMemory>> {
  const access = await mine(COMPANY_MEMORY_PERMISSION);
  if (access === null) return { view: FORBIDDEN };
  const parsed = z.boolean().safeParse(enabled);
  if (!parsed.success) return { view: INVALID };
  const result = await setCompanyMemory(access.session, parsed.data);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/ai");
  return { ok: true, value: result.value };
}
