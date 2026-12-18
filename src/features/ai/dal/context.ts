import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import type { ChatContext } from "../chat-rules";
import { pickBody } from "../pick-rules";

/**
 * 4b, the context of a conversation in the backend: how full the room of the model is
 * (`GET /ai/conversations/:id/context`; `GET /ai/context` for a new chat) and "Summarize and go on" (`POST /ai/conversations/:id/summarize`).
 */

/** How long the web waits for "Summarize and go on" (a summary of a long conversation, by a local model). */
const SUMMARY_MS = 300_000;

const pathOf = (conversationId: string) =>
  `/ai/conversations/${encodeURIComponent(conversationId)}`;

const contextWire = z.object({
  window: z.number(),
  reserved: z.number(),
  room: z.number(),
  used: z.number(),
  percent: z.number(),
  parts: z.object({ instructions: z.number(), summary: z.number(), messages: z.number() }),
  summarizable: z.number(),
  summary_at: z.number(),
  auto_summary: z.boolean(),
  summary_credits_estimate: z.number().nullish(),
});

const contextOf = (wire: z.infer<typeof contextWire>): ChatContext => ({
  window: wire.window,
  reserved: wire.reserved,
  room: wire.room,
  used: wire.used,
  percent: wire.percent,
  parts: wire.parts,
  summarizable: wire.summarizable,
  summaryAt: wire.summary_at,
  autoSummary: wire.auto_summary,
  summaryCredits: wire.summary_credits_estimate ?? 0,
});

/** 4b: how full the room of the model of [tier] is for one of my conversations, or for one not started yet (`null`). */
export async function getConversationContext(
  session: SessionData,
  conversationId: string | null,
  tier: string,
): Promise<Result<ChatContext, ApiError>> {
  const result = await tenshi().request({
    path: conversationId === null ? "/ai/context" : `${pathOf(conversationId)}/context`,
    query: pickBody(tier),
    accessToken: session.at,
    schema: envelope(contextWire),
  });
  return result.ok ? ok(contextOf(result.value.data)) : result;
}

/** 4b: "Summarize and go on": the older messages become a summary; answers the context after it. */
export async function summarizeConversation(
  session: SessionData,
  conversationId: string,
  tier: string,
): Promise<Result<{ credits: number; context: ChatContext }, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${pathOf(conversationId)}/summarize`,
    body: pickBody(tier),
    accessToken: session.at,
    // The model writes the summary while the web waits: a local model may take minutes
    timeoutMs: SUMMARY_MS,
    schema: envelope(z.object({ credits: z.number().nullish(), context: contextWire })),
  });
  return result.ok
    ? ok({ credits: result.value.data.credits ?? 0, context: contextOf(result.value.data.context) })
    : result;
}
