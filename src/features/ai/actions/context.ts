"use server";

import { z } from "zod";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can, hasModule } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { CONVERSATION_ID, type ChatContext } from "../chat-rules";
import { PICK } from "../pick-rules";
import { getConversationContext, summarizeConversation } from "../dal/context";

/** What an action of the context answers when it could not be done. */
type Failed = { ok?: false; view: ErrorView };

const FORBIDDEN: ErrorView = { kind: "forbidden" };
const INVALID: ErrorView = { kind: "refused" };

const conversationId = z.string().regex(CONVERSATION_ID);
const tierSchema = z.string().regex(PICK);

/** Who may use the chat here: the module `ai` and the permission of the AI (the backend decides again). */
async function chatter(permission: string) {
  const access = await requireContext();
  return hasModule(access.context, "ai") && can(access.context, permission) ? access : null;
}

/** 4b: how full one of my conversations, or a new one (`null`), is for the model of [tier]. */
export async function contextAction(
  id: string | null,
  tier: string,
): Promise<{ ok: true; context: ChatContext } | Failed> {
  const access = await chatter("ai.get_by_id");
  if (access === null) return { view: FORBIDDEN };
  if (
    (id !== null && !conversationId.safeParse(id).success) ||
    !tierSchema.safeParse(tier).success
  ) {
    return { view: INVALID };
  }
  const result = await getConversationContext(access.session, id, tier);
  return result.ok ? { ok: true, context: result.value } : { view: errorViewOf(result.error) };
}

/** 4b: "Summarize and go on" by hand: what it cost and the context after it. */
export async function summarizeAction(
  id: string,
  tier: string,
): Promise<{ ok: true; credits: number; context: ChatContext } | Failed> {
  const access = await chatter("ai.create");
  if (access === null) return { view: FORBIDDEN };
  if (!conversationId.safeParse(id).success || !tierSchema.safeParse(tier).success) {
    return { view: INVALID };
  }
  const result = await summarizeConversation(access.session, id, tier);
  if (result.ok) return { ok: true, ...result.value };
  // The only 409: the last messages always stay, so there is nothing to summarize yet
  if (result.error.kind === "http" && result.error.status === 409) {
    return { view: { kind: "refused", reason: "nothing_to_summarize" } };
  }
  return { view: errorViewOf(result.error) };
}
