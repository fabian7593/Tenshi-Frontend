"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { getMyCredits, hasWallet } from "@/features/credits/server";
import { CONVERSATION_ID, type ConversationRow, type ConversationView } from "../chat-rules";
import {
  deleteConversation,
  getConversation,
  listConversations,
  renameConversation,
  saveFeedback,
  stopAnswer,
  type FeedbackBody,
} from "../dal/chat";

/** What an action of the chat answers when it could not be done. */
type Failed = { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const conversationId = z.string().regex(CONVERSATION_ID);

/** Who may use the chat here: the module `ai` and the permission of the AI (the backend decides again). */
async function chatter(permission: string) {
  const access = await requireContext();
  return hasModule(access.context, "ai") && can(access.context, permission) ? access : null;
}

/**
 * The conversation as the backend has it now, and the credits there are: while it answers a question nobody is reading
 * live (3.1.27), after "Stop" or after an error in the middle of an answer.
 */
export async function reloadConversationAction(
  id: string,
): Promise<{ ok: true; conversation: ConversationView; available: number | null } | Failed> {
  const access = await chatter("ai.get_by_id");
  if (access === null) return { view: FORBIDDEN };
  if (!conversationId.safeParse(id).success) return { view: INVALID };
  const [conversation, wallet] = await Promise.all([
    getConversation(access.session, id),
    hasWallet(access.context) ? getMyCredits(access.session) : Promise.resolve(null),
  ]);
  if (!conversation.ok) return { view: errorViewOf(conversation.error) };
  return {
    ok: true,
    conversation: conversation.value,
    available:
      wallet?.ok === true && wallet.value.paidByAgency === null ? wallet.value.available : null,
  };
}

/** 3.1.27: my conversations again, while one of them answers a question the person is not looking at. */
export async function conversationsAction(): Promise<
  { ok: true; rows: ConversationRow[] } | Failed
> {
  const access = await chatter("ai.get_all");
  if (access === null) return { view: FORBIDDEN };
  const rows = await listConversations(access.session);
  return rows.ok ? { ok: true, rows: rows.value } : { view: errorViewOf(rows.error) };
}

/** 3.1.27, "Stop": the answer ends where it is and what was written is kept. `stopped: false`: nobody writes one. */
export async function stopAnswerAction(
  id: string,
): Promise<{ ok: true; stopped: boolean } | Failed> {
  const access = await chatter("ai.create");
  if (access === null) return { view: FORBIDDEN };
  if (!conversationId.safeParse(id).success) return { view: INVALID };
  const result = await stopAnswer(access.session, id);
  return result.ok ? { ok: true, stopped: result.value } : { view: errorViewOf(result.error) };
}

const titleSchema = z.string().trim().min(1).max(200);

/** A new title for one of my conversations. */
export async function renameConversationAction(
  id: string,
  title: string,
): Promise<{ ok: true; title: string } | Failed> {
  const access = await chatter("ai.update");
  if (access === null) return { view: FORBIDDEN };
  const parsed = titleSchema.safeParse(title);
  if (!conversationId.safeParse(id).success || !parsed.success) return { view: INVALID };
  const result = await renameConversation(access.session, id, parsed.data);
  return result.ok ? { ok: true, title: parsed.data } : { view: errorViewOf(result.error) };
}

/** Deletes one of my conversations for good. */
export async function deleteConversationAction(id: string): Promise<{ ok: true } | Failed> {
  const access = await chatter("ai.delete");
  if (access === null) return { view: FORBIDDEN };
  if (!conversationId.safeParse(id).success) return { view: INVALID };
  const result = await deleteConversation(access.session, id);
  return result.ok ? { ok: true } : { view: errorViewOf(result.error) };
}

const feedbackSchema = z
  .object({
    useful: z.boolean(),
    reason: z
      .string()
      .regex(/^[a-z_]{1,50}$/)
      .optional(),
    comment: z.string().trim().max(1000).optional(),
  })
  .nullable();

/** "Useful" or "Not useful" (with its reason and comment) of an answer, or the vote taken back (`null`). */
export async function feedbackAction(
  id: string,
  messageId: number,
  body: FeedbackBody,
): Promise<{ ok: true } | Failed> {
  const access = await chatter("ai.update");
  if (access === null) return { view: FORBIDDEN };
  const parsed = feedbackSchema.safeParse(body);
  if (
    !conversationId.safeParse(id).success ||
    !Number.isSafeInteger(messageId) ||
    !parsed.success
  ) {
    return { view: INVALID };
  }
  const clean =
    parsed.data === null
      ? null
      : {
          useful: parsed.data.useful,
          ...(parsed.data.useful || parsed.data.reason === undefined
            ? {}
            : { reason: parsed.data.reason }),
          ...(parsed.data.comment === undefined || parsed.data.comment === ""
            ? {}
            : { comment: parsed.data.comment }),
        };
  const result = await saveFeedback(access.session, id, messageId, clean);
  return result.ok ? { ok: true } : { view: errorViewOf(result.error) };
}
