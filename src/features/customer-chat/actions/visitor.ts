"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { errorViewOf } from "@/lib/api-error";
import { getConfig } from "@/lib/config/server";
import { clientIpFrom } from "@/lib/security/client-ip";
import { askChat, getHistory, leaveEmail, type VisitorCall } from "../dal/visitor";
import { EMAIL_MAX, isVisitorSession, LANGUAGES, type ChatTurn, type VisitorReply } from "../rules";
import { openTicket } from "../ticket";

/**
 * What the page of a visitor asks (no session: the ticket the server signed when it drew the page says which chat and
 * where). The answers never carry anything technical: only what the visitor may read.
 */

/** Why a visitor got no answer. */
export type VisitorProblem =
  "closed" | "tooMany" | "tooLong" | "invalidEmail" | "noConversation" | "unavailable";

export type VisitorAnswer<T> = { ok: true; value: T } | { ok: false; problem: VisitorProblem };

const MESSAGE_MAX = 4000;
const emailSchema = z.string().trim().pipe(z.email().max(EMAIL_MAX));

const fail = (problem: VisitorProblem) => ({ ok: false as const, problem });

type Failure = Parameters<typeof errorViewOf>[0];

/** The words a visitor reads for a refused call. */
function problemOf(error: Failure): VisitorProblem {
  const view = errorViewOf(error);
  if (view.kind === "tooMany") return "tooMany";
  if (view.kind === "unavailable") return "unavailable";
  if (view.reason === "no_conversation") return "noConversation";
  // Turned off, a new key, out of the plan, or a website it may not open from: for the visitor it is closed
  if (view.kind === "notFound" || view.kind === "forbidden") return "closed";
  const field = view.issues?.[0]?.field;
  if (field === "email") return "invalidEmail";
  if (field === "message") return "tooLong";
  return "unavailable";
}

async function callOf(ticket: unknown): Promise<VisitorCall | null> {
  const config = getConfig();
  const opened = openTicket(ticket, config.sessionKeys);
  if (opened === null) return null;
  return {
    key: opened.key,
    origin: opened.origin,
    clientIp: clientIpFrom(await headers(), config.trustedProxyHops),
  };
}

/** The conversation this visitor already has here, to draw it again. */
export async function visitorHistoryAction(
  ticket: unknown,
  session: unknown,
): Promise<VisitorAnswer<{ turns: ChatTurn[]; emailLeft: boolean }>> {
  const call = await callOf(ticket);
  if (call === null) return fail("closed");
  if (!isVisitorSession(session)) return { ok: true, value: { turns: [], emailLeft: false } };
  const result = await getHistory(call, session);
  return result.ok ? { ok: true, value: result.value } : fail(problemOf(result.error));
}

/** One question of the visitor, and the answer of the chat. */
export async function visitorAskAction(
  ticket: unknown,
  session: unknown,
  message: unknown,
  language: unknown,
): Promise<VisitorAnswer<VisitorReply>> {
  const call = await callOf(ticket);
  if (call === null) return fail("closed");
  if (typeof message !== "string" || message.trim() === "") return fail("tooLong");
  if (message.length > MESSAGE_MAX) return fail("tooLong");
  const result = await askChat(call, {
    session: isVisitorSession(session) ? session : null,
    message: message.trim(),
    language: LANGUAGES.find((one) => one === language) ?? "en",
  });
  return result.ok ? { ok: true, value: result.value } : fail(problemOf(result.error));
}

/** The email the company writes back to. */
export async function visitorEmailAction(
  ticket: unknown,
  session: unknown,
  email: unknown,
): Promise<VisitorAnswer<null>> {
  const call = await callOf(ticket);
  if (call === null) return fail("closed");
  if (!isVisitorSession(session)) return fail("noConversation");
  const parsed = emailSchema.safeParse(email);
  if (!parsed.success) return fail("invalidEmail");
  const result = await leaveEmail(call, { session, email: parsed.data });
  return result.ok ? { ok: true, value: null } : fail(problemOf(result.error));
}
