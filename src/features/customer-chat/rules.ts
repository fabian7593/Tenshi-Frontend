/**
 * The chat for the customers of your customer (spec 130, 5.10; backend module `customer_chat`): the pure part, used by
 * the server and by the browser. The visitors of the website of a company ask with no account; the AI answers only from
 * the files of that company, and the company pays with its credits.
 */

export const CUSTOMER_CHAT_MODULE = "customer_chat";
/** The permission of who sets up the chat of a company (the owner and the admins). */
export const CUSTOMER_CHAT_PERMISSION = "ai.customer_chat";
/** The tab of the company page, and the page of the account in a SaaS without companies. */
export const CUSTOMER_CHAT_ORG_HREF = "/org/customer-chat";
export const CUSTOMER_CHAT_OWN_HREF = "/customer-chat";
/** The page of the visitors (outside the signed-in app) and the script a website pastes. */
export const HOSTED_PREFIX = "/c/";
export const WIDGET_PATH = "/c/widget.js";
/** The value of `x-embed-origin` for the page of the company itself. */
export const HOSTED = "hosted";
/** The message the page of the chat sends to the website that frames it (open or closed). */
export const WIDGET_MESSAGE = "tenshi-customer-chat";

export const CHAT_STATES = ["not_in_plan", "on", "off"] as const;
export type ChatState = (typeof CHAT_STATES)[number];
export const SOURCE_MODES = ["all", "chosen"] as const;
export type SourceMode = (typeof SOURCE_MODES)[number];
export const ANSWER_KINDS = ["answer", "unknown", "out_of_bounds", "unavailable", "limit"] as const;
export type AnswerKind = (typeof ANSWER_KINDS)[number];
export const MESSAGE_KINDS = ["question", ...ANSWER_KINDS] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

/** The most the backend takes (it says its own numbers in `limits`; these only guard the form). */
export const GREETING_MAX = 300;
export const MONTHLY_MAX = 1_000_000;
export const EMAIL_MAX = 254;
/** The color of a chat that has none. */
export const DEFAULT_COLOR = "#0f766e";

export interface ChatSettings {
  enabled: boolean;
  greeting: string | null;
  color: string | null;
  sources: SourceMode;
  sourceIds: number[];
  origins: string[];
  hostedPage: boolean;
  /** Null until the first save. */
  publicKey: string | null;
  monthlyLimit: number | null;
}

export interface ChatUsage {
  used: number;
  /** The lowest of the plan and the own limit; null: no limit. */
  limit: number | null;
  planLimit: number | null;
  resetsAt: string;
}

export interface ChatFile {
  id: number;
  name: string;
  ready: boolean;
}

/** A website that opened the line of the chat (`allowed`: it is in the list, so the chat shows there). */
export interface ChatSighting {
  website: string;
  allowed: boolean;
  lastAt: string;
}

export interface ChatView {
  state: ChatState;
  settings: ChatSettings;
  usage: ChatUsage;
  files: ChatFile[];
  /** Where the line of this chat was opened in the last weeks, the last first. */
  seen: ChatSighting[];
  limits: { maxMessageChars: number; maxOrigins: number; keepDays: number };
}

export interface ConversationSummary {
  id: string;
  createdAt: string;
  lastAt: string;
  language: string;
  /** `page`: the page of the company itself; `website`: one of its websites. */
  place: "page" | "website";
  website: string | null;
  messages: number;
  emailLeft: boolean;
  preview: string | null;
  credits: number;
}

export interface ChatTurn {
  role: "visitor" | "assistant";
  kind: MessageKind;
  content: string;
  at: string;
}

export interface ConversationDetail extends ConversationSummary {
  email: string | null;
  emailAt: string | null;
  turns: ChatTurn[];
}

export interface ConversationPage {
  conversations: ConversationSummary[];
  total: number;
  page: number;
  size: number;
}

/** What the form sends (`PUT /customer-chat`). */
export interface ChatSettingsBody {
  enabled: boolean;
  greeting: string | null;
  color: string | null;
  sources: SourceMode;
  source_ids: number[];
  origins: string[];
  hosted_page: boolean;
  monthly_limit: number | null;
}

/** What the page of a visitor needs to draw the chat. */
export interface PublicChat {
  name: string | null;
  greeting: string | null;
  color: string | null;
  maxMessageChars: number;
  hostedPage: boolean;
  origins: string[];
}

/** One answer of the chat to a visitor. */
export interface VisitorReply {
  session: string;
  kind: AnswerKind;
  answer: string | null;
  offerEmail: boolean;
  emailLeft: boolean;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

/**
 * A website as the backend keeps it (`https://www.example.com`), or null when it is not one: https only (http only for
 * this computer), no user, no `*`. The same rule as the backend, so the form says it before saving.
 */
export function normalizeOrigin(value: string): string | null {
  const text = value.trim();
  if (text === "" || text.includes("*") || /\s/.test(text)) return null;
  let url: URL;
  try {
    url = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  if (url.username !== "" || url.password !== "") return null;
  const local = LOCAL_HOSTS.has(url.hostname);
  if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
  if (!local && !url.hostname.includes(".")) return null;
  // A page of the website counts as the website: only its origin is kept
  return `${url.protocol}//${url.host}`.toLowerCase();
}

const KEY = /^cc_[A-Za-z0-9_-]{20,40}$/;
/** A public key of a chat (`cc_...`): the only thing a visitor page reads from its address. */
export const isPublicKey = (value: unknown): value is string =>
  typeof value === "string" && KEY.test(value);

const SESSION = /^[A-Za-z0-9_-]{40,64}$/;
/** The token a visitor keeps between questions. */
export const isVisitorSession = (value: unknown): value is string =>
  typeof value === "string" && SESSION.test(value);

const COLOR = /^#[0-9a-f]{6}$/i;
/** `#rrggbb`, or null. */
export const colorOf = (value: string | null | undefined): string | null =>
  value !== null && value !== undefined && COLOR.test(value.trim())
    ? value.trim().toLowerCase()
    : null;

/** Black or white, whichever reads better on [color] (WCAG relative luminance). */
export function textOn(color: string): "#000000" | "#ffffff" {
  const hex = colorOf(color) ?? DEFAULT_COLOR;
  const channel = (index: number) => {
    const value = parseInt(hex.slice(index, index + 2), 16) / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  const luminance = 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
  // Contrast with white is (1.05)/(L+0.05); with black (L+0.05)/0.05: white wins below L of about 0.179
  return luminance > 0.179 ? "#000000" : "#ffffff";
}

/** The line a company pastes in its website, before `</body>`. */
export const snippetOf = (webOrigin: string, key: string): string =>
  `<script src="${webOrigin}${WIDGET_PATH}" data-key="${key}" async></script>`;

/** The page of its own, to share as a link. */
export const hostedLinkOf = (webOrigin: string, key: string): string =>
  `${webOrigin}${HOSTED_PREFIX}${key}`;

/** The key of `/c/<key>`, or null for any other address (the script `/c/widget.js` included). */
export function keyOfPath(pathname: string): string | null {
  if (!pathname.startsWith(HOSTED_PREFIX)) return null;
  const rest = pathname.slice(HOSTED_PREFIX.length);
  return isPublicKey(rest) ? rest : null;
}

/**
 * Where a page of a visitor was opened, as the backend must hear it: inside a frame (the script on a website) it is the
 * website the script said, only when the company listed it; opened by itself, it is the page of the company (when the
 * company allows it). Null: it may not open here. The browser enforces the frame side with `frame-ancestors`.
 */
export function embedOriginOf(input: {
  /** `sec-fetch-dest` of the request of the page. */
  destination: string | null;
  /** `?origin=` that the script added. */
  asked: string | null;
  origins: readonly string[];
  hostedPage: boolean;
}): string | null {
  if (input.destination === "iframe") {
    const asked = input.asked === null ? null : normalizeOrigin(input.asked);
    return asked !== null && input.origins.includes(asked) ? asked : null;
  }
  return input.hostedPage ? HOSTED : null;
}

export interface ChatInstall {
  /** The chat is on (and the plan includes it). */
  on: boolean;
  /** There is at least one website in its list. */
  listed: boolean;
  line: "locked" | "waiting" | "seen";
  /** The last website where the line was seen, listed or not. */
  seen: ChatSighting | null;
  /** The website where the chat shows right now. */
  working: ChatSighting | null;
  /** Websites with the line where the chat does not show: their address is not in the list. */
  refused: ChatSighting[];
}

/** What is ready and what is missing for the chat to show on the website of the company. */
export function installOf(view: ChatView): ChatInstall {
  const on = view.state === "on";
  const listed = view.settings.origins.length > 0;
  const allowed = view.seen.find((one) => one.allowed) ?? null;
  return {
    on,
    listed,
    line: view.settings.publicKey === null ? "locked" : allowed === null ? "waiting" : "seen",
    seen: allowed ?? view.seen[0] ?? null,
    working: on ? allowed : null,
    refused: view.seen.filter((one) => !one.allowed),
  };
}

/** Whether what is written in the form is not saved yet. */
export const isUnsaved = (settings: ChatSettings, saved: ChatSettings): boolean =>
  JSON.stringify(bodyOf(settings)) !== JSON.stringify(bodyOf(saved)) ||
  (settings.color?.trim() ?? "") !== (saved.color ?? "");

/** The used part of the month, 0 to 100 (null: no limit). */
export const usedPercent = (usage: ChatUsage): number | null =>
  usage.limit === null || usage.limit <= 0
    ? null
    : Math.min(100, Math.round((usage.used / usage.limit) * 100));

/** The body of the form for the backend: trimmed texts, nulls for what is empty. */
export function bodyOf(settings: ChatSettings): ChatSettingsBody {
  const greeting = settings.greeting?.trim() ?? "";
  return {
    enabled: settings.enabled,
    greeting: greeting === "" ? null : greeting,
    color: colorOf(settings.color),
    sources: settings.sources,
    source_ids: settings.sources === "chosen" ? settings.sourceIds : [],
    origins: settings.origins,
    hosted_page: settings.hostedPage,
    monthly_limit: settings.monthlyLimit,
  };
}

/** The language of a visitor that the chat speaks: the one of the page, else English. */
export const LANGUAGES = ["en", "es", "pt-BR", "zh-CN", "ja"] as const;
export const visitorLanguageOf = (locale: string): (typeof LANGUAGES)[number] =>
  LANGUAGES.find((language) => language === locale) ?? "en";
