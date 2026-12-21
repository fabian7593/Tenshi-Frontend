"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import type { SessionData } from "@/lib/session/payload";
import { requireContext } from "@/features/auth/server";
import { mayManageChat } from "../access";
import { forgetEmbed } from "../embed";
import {
  deleteConversation,
  getChat,
  getConversation,
  getConversations,
  rotateKey,
  saveChat,
} from "../dal/company";
import {
  GREETING_MAX,
  MONTHLY_MAX,
  SOURCE_MODES,
  type ChatView,
  type ConversationDetail,
  type ConversationPage,
} from "../rules";

/** What an action answers: its value, or why not. */
export type Answer<T = null> = { ok: true; value: T } | { ok?: false; view: ErrorView };

const FORBIDDEN = { view: { kind: "forbidden" } } as const;
const INVALID = { view: { kind: "refused" } } as const;
const PAGE_SIZES = [10, 25, 50] as const;

const bodySchema = z
  .object({
    enabled: z.boolean(),
    greeting: z.string().max(GREETING_MAX).nullable(),
    color: z
      .string()
      .regex(/^#[0-9a-fA-F]{6}$/)
      .nullable(),
    sources: z.enum(SOURCE_MODES),
    source_ids: z.array(z.number().int().positive()).max(200),
    // The backend says which website is not one, with its own rule
    origins: z.array(z.string().min(1).max(200)).max(50),
    hosted_page: z.boolean(),
    monthly_limit: z.number().int().min(1).max(MONTHLY_MAX).nullable(),
  })
  .strict();
const CONVERSATION_ID = /^[0-9a-fA-F-]{36}$/;

type Failure = Parameters<typeof errorViewOf>[0];

/** Runs [work] with the session of who may set up the chat here. */
async function asManager<T>(
  work: (session: SessionData) => Promise<{ ok: true; value: T } | { ok: false; error: Failure }>,
): Promise<Answer<T>> {
  const { session, context } = await requireContext();
  if (!mayManageChat(context)) return FORBIDDEN;
  const result = await work(session);
  return result.ok ? { ok: true, value: result.value } : { view: errorViewOf(result.error) };
}

/** Keeps the whole settings of the chat; answers the chat as it is now. */
export async function saveChatAction(body: unknown): Promise<Answer<ChatView>> {
  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) return INVALID;
  const answer = await asManager((session) => saveChat(session, parsed.data));
  if (answer.ok === true) forgetEmbed(answer.value.settings.publicKey);
  return answer;
}

/** The chat as it is now (did somebody already open the website with the line?). */
export async function chatAction(): Promise<Answer<ChatView>> {
  return asManager((session) => getChat(session));
}

/** A new public key: the line pasted with the old one stops working at once. */
export async function rotateKeyAction(): Promise<Answer<ChatView>> {
  return asManager((session) => rotateKey(session));
}

/** One page of the conversations, the newest first. */
export async function conversationsAction(
  page: unknown,
  size: unknown,
): Promise<Answer<ConversationPage>> {
  const which = typeof page === "number" && Number.isInteger(page) && page >= 1 ? page : null;
  const rows = PAGE_SIZES.find((one) => one === size) ?? null;
  if (which === null || rows === null) return INVALID;
  return asManager((session) => getConversations(session, which, rows));
}

/** One conversation with its messages. */
export async function conversationAction(id: unknown): Promise<Answer<ConversationDetail>> {
  if (typeof id !== "string" || !CONVERSATION_ID.test(id)) return INVALID;
  return asManager((session) => getConversation(session, id));
}

/** Deletes one conversation with its messages. */
export async function deleteConversationAction(id: unknown): Promise<Answer> {
  if (typeof id !== "string" || !CONVERSATION_ID.test(id)) return INVALID;
  return asManager((session) => deleteConversation(session, id));
}
