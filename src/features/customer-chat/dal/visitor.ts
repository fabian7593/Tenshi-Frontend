import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import {
  ANSWER_KINDS,
  MESSAGE_KINDS,
  type ChatTurn,
  type PublicChat,
  type VisitorReply,
} from "../rules";

/**
 * The public door of the chat (no session, no token): what the page of a visitor asks on their behalf. The web says to
 * the backend where the page was opened (`x-embed-origin`, trusted only with the API key of the web) and the IP of the
 * visitor, so the limits of the backend are per visitor and never per web server.
 */

/** Headers of the web for the backend; never sent by the browser itself. */
export const EMBED_ORIGIN_HEADER = "x-embed-origin";
export const VISITOR_SESSION_HEADER = "x-visitor-session";

const publicWire = z.object({
  name: z.string().nullish(),
  greeting: z.string().nullish(),
  color: z.string().nullish(),
  max_message_chars: z.number(),
  hosted_page: z.boolean(),
  origins: z.array(z.string()).catch([]),
});

const replyWire = z.object({
  session: z.string(),
  kind: z.enum(ANSWER_KINDS),
  answer: z.string().nullish(),
  offer_email: z.boolean(),
  email_left: z.boolean().catch(false),
});

const historyWire = z.object({
  messages: z.array(
    z.object({
      role: z.enum(["visitor", "assistant"]),
      kind: z.enum(MESSAGE_KINDS).catch("unknown"),
      content: z.string(),
      created_date: z.string(),
    }),
  ),
  email_left: z.boolean(),
});

const base = (key: string) => `/customer-chat/public/${encodeURIComponent(key)}`;

/** `GET /customer-chat/public/:key`: what the page needs to draw the chat; a key that is not open answers 404. */
export async function getPublicChat(
  key: string,
  clientIp: string | undefined,
): Promise<Result<PublicChat, ApiError>> {
  const result = await tenshi().request({
    path: base(key),
    ...(clientIp === undefined ? {} : { clientIp }),
    schema: envelope(publicWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    name: wire.name ?? null,
    greeting: wire.greeting ?? null,
    color: wire.color ?? null,
    maxMessageChars: wire.max_message_chars,
    hostedPage: wire.hosted_page,
    origins: wire.origins,
  });
}

/**
 * `POST /customer-chat/public/:key/opened`: the line of a company was opened on [website], also when the chat does not
 * show there. The company reads it in its screen. A failure is nothing for the visitor.
 */
export async function noteOpened(
  key: string,
  website: string,
  clientIp: string | undefined,
): Promise<void> {
  await tenshi().request({
    method: "POST",
    path: `${base(key)}/opened`,
    headers: { [EMBED_ORIGIN_HEADER]: website },
    ...(clientIp === undefined ? {} : { clientIp }),
    body: {},
  });
}

export interface VisitorCall {
  key: string;
  /** A website of the company, or `hosted`. */
  origin: string;
  clientIp: string | undefined;
}

const headersOf = (call: VisitorCall, session: string | null): Record<string, string> => ({
  [EMBED_ORIGIN_HEADER]: call.origin,
  ...(session === null ? {} : { [VISITOR_SESSION_HEADER]: session }),
});

/** `GET /customer-chat/public/:key/messages`: the conversation of this visitor, to draw it again. */
export async function getHistory(
  call: VisitorCall,
  session: string,
): Promise<Result<{ turns: ChatTurn[]; emailLeft: boolean }, ApiError>> {
  const result = await tenshi().request({
    path: `${base(call.key)}/messages`,
    headers: headersOf(call, session),
    ...(call.clientIp === undefined ? {} : { clientIp: call.clientIp }),
    schema: envelope(historyWire),
  });
  if (!result.ok) return result;
  return ok({
    turns: result.value.data.messages.map((message) => ({
      role: message.role,
      kind: message.kind,
      content: message.content,
      at: message.created_date,
    })),
    emailLeft: result.value.data.email_left,
  });
}

/** `POST /customer-chat/public/:key/messages`: one question, and the answer of the chat. */
export async function askChat(
  call: VisitorCall,
  input: { session: string | null; message: string; language: string },
): Promise<Result<VisitorReply, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${base(call.key)}/messages`,
    headers: headersOf(call, null),
    ...(call.clientIp === undefined ? {} : { clientIp: call.clientIp }),
    body: { session: input.session, message: input.message, language: input.language },
    // The model may take a while; the visitor sees that it is writing
    timeoutMs: 60_000,
    schema: envelope(replyWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    session: wire.session,
    kind: wire.kind,
    answer: wire.answer ?? null,
    offerEmail: wire.offer_email,
    emailLeft: wire.email_left,
  });
}

/** `POST /customer-chat/public/:key/email`: the email the company writes back to. */
export async function leaveEmail(
  call: VisitorCall,
  input: { session: string; email: string },
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: `${base(call.key)}/email`,
    headers: headersOf(call, null),
    ...(call.clientIp === undefined ? {} : { clientIp: call.clientIp }),
    body: { session: input.session, email: input.email },
  });
  return result.ok ? ok(null) : result;
}
