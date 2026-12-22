import "server-only";
import { z } from "zod";
import { envelope, ok, tenshi } from "@/lib/tenshi";
import type { ApiError, Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";
import {
  CHAT_STATES,
  MESSAGE_KINDS,
  SOURCE_MODES,
  type ChatSettingsBody,
  type ChatView,
  type ConversationDetail,
  type ConversationPage,
  type ConversationSummary,
} from "../rules";

/**
 * The chat of the company for its visitors (backend module `customer_chat`): its settings, its month and its
 * conversations. The backend answers only the chat of the company that is entered (or of the account without companies)
 * and checks `ai.customer_chat` again on every call.
 */

const settingsWire = z.object({
  enabled: z.boolean(),
  greeting: z.string().nullish(),
  color: z.string().nullish(),
  sources: z.enum(SOURCE_MODES).catch("all"),
  source_ids: z.array(z.number()).catch([]),
  origins: z.array(z.string()).catch([]),
  hosted_page: z.boolean(),
  monthly_limit: z.number().nullish(),
  public_key: z.string().nullish(),
});

const viewWire = z.object({
  state: z.enum(CHAT_STATES),
  settings: settingsWire,
  usage: z.object({
    used: z.number(),
    limit: z.number().nullish(),
    plan_limit: z.number().nullish(),
    resets_at: z.string(),
  }),
  files: z.array(z.object({ id: z.number(), name: z.string(), ready: z.boolean() })).catch([]),
  seen: z
    .array(z.object({ website: z.string(), allowed: z.boolean(), last_date: z.string() }))
    .catch([]),
  limits: z.object({
    max_message_chars: z.number(),
    max_origins: z.number(),
    keep_days: z.number(),
  }),
});

const summaryWire = z.object({
  id: z.string(),
  created_date: z.string(),
  last_date: z.string(),
  language: z.string(),
  place: z.enum(["page", "website"]).catch("website"),
  website: z.string().nullish(),
  messages: z.number(),
  email_left: z.boolean(),
  preview: z.string().nullish(),
  credits: z.number().catch(0),
});

const detailWire = summaryWire.extend({
  email: z.string().nullish(),
  email_date: z.string().nullish(),
  messages: z.array(
    z.object({
      role: z.enum(["visitor", "assistant"]),
      kind: z.enum(MESSAGE_KINDS).catch("unknown"),
      content: z.string(),
      created_date: z.string(),
    }),
  ),
});

/** The list in `data` and the page in `pagination`, like every list of the API. */
const pageEnvelope = envelope(z.array(summaryWire)).extend({
  pagination: z.object({ total: z.number(), page: z.number(), size: z.number() }).nullish(),
});

const viewOf = (wire: z.infer<typeof viewWire>): ChatView => ({
  state: wire.state,
  settings: {
    enabled: wire.settings.enabled,
    greeting: wire.settings.greeting ?? null,
    color: wire.settings.color ?? null,
    sources: wire.settings.sources,
    sourceIds: wire.settings.source_ids,
    origins: wire.settings.origins,
    hostedPage: wire.settings.hosted_page,
    publicKey: wire.settings.public_key ?? null,
    monthlyLimit: wire.settings.monthly_limit ?? null,
  },
  usage: {
    used: wire.usage.used,
    limit: wire.usage.limit ?? null,
    planLimit: wire.usage.plan_limit ?? null,
    resetsAt: wire.usage.resets_at,
  },
  files: wire.files,
  seen: wire.seen.map((one) => ({
    website: one.website,
    allowed: one.allowed,
    lastAt: one.last_date,
  })),
  limits: {
    maxMessageChars: wire.limits.max_message_chars,
    maxOrigins: wire.limits.max_origins,
    keepDays: wire.limits.keep_days,
  },
});

const summaryOf = (wire: z.infer<typeof summaryWire>): ConversationSummary => ({
  id: wire.id,
  createdAt: wire.created_date,
  lastAt: wire.last_date,
  language: wire.language,
  place: wire.place,
  website: wire.website ?? null,
  messages: wire.messages,
  emailLeft: wire.email_left,
  preview: wire.preview ?? null,
  credits: wire.credits,
});

const conversationPath = (id: string) => `/customer-chat/conversations/${encodeURIComponent(id)}`;

/** `GET /customer-chat`. */
export async function getChat(session: SessionData): Promise<Result<ChatView, ApiError>> {
  const result = await tenshi().request({
    path: "/customer-chat",
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}

/** `PUT /customer-chat`: the whole settings; it answers the chat as it is now. */
export async function saveChat(
  session: SessionData,
  body: ChatSettingsBody,
): Promise<Result<ChatView, ApiError>> {
  const result = await tenshi().request({
    method: "PUT",
    path: "/customer-chat",
    accessToken: session.at,
    body,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}

/** `POST /customer-chat/key`: a new public key; the line pasted with the old one stops working. */
export async function rotateKey(session: SessionData): Promise<Result<ChatView, ApiError>> {
  const result = await tenshi().request({
    method: "POST",
    path: "/customer-chat/key",
    accessToken: session.at,
    schema: envelope(viewWire),
  });
  return result.ok ? ok(viewOf(result.value.data)) : result;
}

/** `GET /customer-chat/conversations`, the newest first. */
export async function getConversations(
  session: SessionData,
  page: number,
  size: number,
): Promise<Result<ConversationPage, ApiError>> {
  const result = await tenshi().request({
    path: "/customer-chat/conversations",
    query: { page, size },
    accessToken: session.at,
    schema: pageEnvelope,
  });
  if (!result.ok) return result;
  const rows = result.value.data;
  const pagination = result.value.pagination;
  return ok({
    conversations: rows.map(summaryOf),
    total: pagination?.total ?? rows.length,
    page: pagination?.page ?? page,
    size: pagination?.size ?? size,
  });
}

/** `GET /customer-chat/conversations/:id`, with its messages. */
export async function getConversation(
  session: SessionData,
  id: string,
): Promise<Result<ConversationDetail, ApiError>> {
  const result = await tenshi().request({
    path: conversationPath(id),
    accessToken: session.at,
    schema: envelope(detailWire),
  });
  if (!result.ok) return result;
  const wire = result.value.data;
  return ok({
    // Here `messages` is the list; the count of the list page is the questions of the visitor
    ...summaryOf({
      ...wire,
      messages: wire.messages.filter((message) => message.role === "visitor").length,
    }),
    email: wire.email ?? null,
    emailAt: wire.email_date ?? null,
    turns: wire.messages.map((message) => ({
      role: message.role,
      kind: message.kind,
      content: message.content,
      at: message.created_date,
    })),
  });
}

/** `DELETE /customer-chat/conversations/:id`. */
export async function deleteConversation(
  session: SessionData,
  id: string,
): Promise<Result<null, ApiError>> {
  const result = await tenshi().request({
    method: "DELETE",
    path: conversationPath(id),
    accessToken: session.at,
  });
  return result.ok ? ok(null) : result;
}
