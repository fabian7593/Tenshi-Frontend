import { randomBytes, randomUUID } from "node:crypto";
import type { FeatureMock, FeatureMockCall, FeatureMockContext } from "./feature-mocks";
import type { Reply } from "./platform";
import type { MockUser } from "./users";

/**
 * Phase 4 (spec 130, 5.10): the chat for the customers of a company in the mock backend. Off by default;
 * `POST /__customer-chat` turns it on for a test (`{ on, plan, files }`) and answers what it keeps, so a test can read
 * the key of a chat and the emails the visitors left. The visitor asks about "gluten" to get an answer; anything else is
 * not in the files. Test-only.
 */

const PERMISSION = "ai.customer_chat";
const HOSTED = "hosted";
const MAX_MESSAGE = 500;
const KEEP_DAYS = 90;

interface Settings {
  enabled: boolean;
  greeting: string | null;
  color: string | null;
  sources: "all" | "chosen";
  source_ids: number[];
  origins: string[];
  hosted_page: boolean;
  monthly_limit: number | null;
  public_key: string | null;
}

interface Turn {
  role: "visitor" | "assistant";
  kind: string;
  content: string;
  created_date: string;
}

interface Conversation {
  id: string;
  space: string;
  session: string;
  origin: string;
  language: string;
  created_date: string;
  last_date: string;
  email: string | null;
  email_date: string | null;
  turns: Turn[];
}

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY customer chat",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, message: string, data: unknown = null): Reply => ({
  status,
  body: envelope(status, message, data),
});
const notFound = (reason = "not_found") => refuse(404, "Not Found", { reason });
const invalid = (field: string, code: string, params: Record<string, unknown> = {}) =>
  refuse(400, "Validation", { errors: [{ field, code, params }] });

const DEFAULTS: Settings = {
  enabled: false,
  greeting: null,
  color: null,
  sources: "all",
  source_ids: [],
  origins: [],
  hosted_page: true,
  monthly_limit: null,
  public_key: null,
};

const LOCAL = new Set(["localhost", "127.0.0.1", "[::1]"]);
function originOf(value: unknown): string | null {
  if (typeof value !== "string" || value.trim() === "" || value.includes("*")) return null;
  try {
    const text = value.trim();
    const url = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`);
    const local = LOCAL.has(url.hostname);
    if (url.protocol !== "https:" && !(url.protocol === "http:" && local)) return null;
    if (!local && !url.hostname.includes(".")) return null;
    return `${url.protocol}//${url.host}`.toLowerCase();
  } catch {
    return null;
  }
}

const firstOfMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
};
const nextMonth = () => {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1)).toISOString();
};

export function createCustomerChatMock(): FeatureMock {
  let on = false;
  let planIncluded = true;
  let files = [
    { id: 1, name: "menu.pdf", ready: true },
    { id: 2, name: "hours.md", ready: true },
  ];
  const chats = new Map<string, Settings>();
  let conversations: Conversation[] = [];
  /** Where the line of each public key was opened, the last first. */
  const seen = new Map<string, { website: string; last_date: string }[]>();

  /** Whose chat a call is about: the company entered, or the account without companies. */
  const spaceOf = (user: MockUser, organizationId: string | null): string | null =>
    user.tenancy === "single"
      ? user.email
      : organizationId === null
        ? null
        : `org:${organizationId}`;
  const manages = (user: MockUser, organizationId: string | null, role: string | null): boolean => {
    if (user.tenancy === "single") return true;
    if (organizationId === null) return false;
    const own = role ?? user.organizations.find((one) => one.id === organizationId)?.role ?? null;
    return own === "owner" || own === "admin";
  };
  const settingsOf = (space: string): Settings => chats.get(space) ?? { ...DEFAULTS };
  const usedThisMonth = (space: string) =>
    conversations.filter(
      (one) => one.space === space && new Date(one.created_date) >= firstOfMonth(),
    ).length;
  const viewOf = (space: string) => {
    const settings = settingsOf(space);
    return {
      state: !planIncluded ? "not_in_plan" : settings.enabled ? "on" : "off",
      settings,
      usage: {
        used: usedThisMonth(space),
        limit: settings.monthly_limit,
        plan_limit: null,
        resets_at: nextMonth(),
      },
      files,
      seen: (seen.get(settings.public_key ?? "") ?? []).map((one) => ({
        ...one,
        allowed: settings.origins.includes(one.website),
      })),
      limits: { max_message_chars: MAX_MESSAGE, max_origins: 10, keep_days: KEEP_DAYS },
    };
  };
  const summaryOf = (one: Conversation) => ({
    id: one.id,
    created_date: one.created_date,
    last_date: one.last_date,
    language: one.language,
    place: one.origin === HOSTED ? "page" : "website",
    website: one.origin === HOSTED ? null : one.origin,
    messages: one.turns.filter((turn) => turn.role === "visitor").length,
    email_left: one.email !== null,
    preview: one.turns.find((turn) => turn.role === "visitor")?.content ?? null,
    credits: one.turns.filter((turn) => turn.kind === "answer").length * 2,
  });

  /** The chat of a public key, open and inside the plan; null when the door is closed for it. */
  const chatOfKey = (key: string): { space: string; settings: Settings } | null => {
    for (const [space, settings] of chats) {
      if (settings.public_key === key && settings.enabled && planIncluded)
        return { space, settings };
    }
    return null;
  };
  /** Where the visitor is: what the web says (with its key), else the browser. */
  const visitorOrigin = (call: FeatureMockCall): string | null => {
    const said = call.headers["x-embed-origin"];
    const browser = call.headers.origin;
    const value = typeof said === "string" ? said : typeof browser === "string" ? browser : null;
    return value === null || value === "null" ? null : value;
  };
  const allowed = (settings: Settings, origin: string | null) =>
    origin !== null &&
    (origin === HOSTED ? settings.hosted_page : settings.origins.includes(origin));

  const publicRoute = (call: FeatureMockCall): Reply | null => {
    const match = /^\/customer-chat\/public\/([^/]+)(\/messages|\/email|\/opened)?$/.exec(
      call.path,
    );
    if (match === null) return null;
    if (!on) return notFound();
    if (match[2] === "/opened") {
      // Always the same answer, also for a chat that is off
      const key = decodeURIComponent(match[1] ?? "");
      const website = call.headers["x-embed-origin"];
      if (typeof website === "string") {
        const others = (seen.get(key) ?? []).filter((one) => one.website !== website);
        seen.set(key, [{ website, last_date: new Date().toISOString() }, ...others]);
      }
      return ok({ received: true });
    }
    const chat = chatOfKey(decodeURIComponent(match[1] ?? ""));
    if (chat === null) return notFound();
    const { space, settings } = chat;
    const part = match[2] ?? "";
    if (part === "" && call.method === "GET") {
      return ok({
        name: space.startsWith("org:") ? "Acme Inc." : null,
        greeting: settings.greeting,
        color: settings.color,
        max_message_chars: MAX_MESSAGE,
        hosted_page: settings.hosted_page,
        origins: settings.origins,
      });
    }
    const origin = visitorOrigin(call);
    if (!allowed(settings, origin))
      return refuse(403, "Forbidden", { reason: "origin_not_allowed" });
    const mine = (session: unknown) =>
      conversations.find((one) => one.space === space && one.session === session) ?? null;
    if (part === "/messages" && call.method === "GET") {
      const found = mine(call.headers["x-visitor-session"]);
      return ok({ messages: found?.turns ?? [], email_left: found?.email != null });
    }
    if (part === "/messages" && call.method === "POST") {
      const message = typeof call.body.message === "string" ? call.body.message.trim() : "";
      if (message === "") return invalid("message", "required");
      if (message.length > MAX_MESSAGE) return invalid("message", "too_long", { max: MAX_MESSAGE });
      const now = new Date().toISOString();
      let found = mine(call.body.session);
      if (found === null) {
        found = {
          id: randomUUID(),
          space,
          session: randomBytes(32).toString("base64url"),
          origin: origin ?? HOSTED,
          language: typeof call.body.language === "string" ? call.body.language : "en",
          created_date: now,
          last_date: now,
          email: null,
          email_date: null,
          turns: [],
        };
        conversations = [found, ...conversations];
      }
      const knows = /gluten/i.test(message);
      const kind = knows ? "answer" : "unknown";
      const answer = knows ? "Yes: the risotto and the grilled fish are gluten-free." : "";
      found.turns.push({ role: "visitor", kind: "question", content: message, created_date: now });
      found.turns.push({ role: "assistant", kind, content: answer, created_date: now });
      found.last_date = now;
      return ok({
        session: found.session,
        kind,
        answer: knows ? answer : null,
        offer_email: !knows,
        email_left: found.email !== null,
      });
    }
    if (part === "/email" && call.method === "POST") {
      const email = typeof call.body.email === "string" ? call.body.email.trim() : "";
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return invalid("email", "format");
      const found = mine(call.body.session);
      if (found === null) return notFound("no_conversation");
      found.email = email;
      found.email_date = new Date().toISOString();
      return ok({ saved: true });
    }
    return null;
  };

  const route = (call: FeatureMockCall, context: FeatureMockContext): Reply | null => {
    if (!call.path.startsWith("/customer-chat") || call.path.startsWith("/customer-chat/public"))
      return null;
    if (!on) return notFound();
    const space = spaceOf(context.user, context.organizationId);
    if (space === null) return refuse(409, "Conflict", { reason: "no_company" });
    if (!manages(context.user, context.organizationId, context.role))
      return refuse(403, "Forbidden", { reason: "forbidden" });
    if (call.path === "/customer-chat" && call.method === "GET") return ok(viewOf(space));
    if (call.path === "/customer-chat" && call.method === "PUT") {
      const body = call.body;
      const enabled = body.enabled === true;
      if (enabled && !planIncluded)
        return refuse(402, "Payment Required", { reason: "not_in_plan" });
      const listed = Array.isArray(body.origins) ? body.origins : [];
      const origins: string[] = [];
      for (const value of listed) {
        const origin = originOf(value);
        if (origin === null) return invalid("origins", "format", { value: String(value) });
        if (!origins.includes(origin)) origins.push(origin);
      }
      const previous = settingsOf(space);
      chats.set(space, {
        enabled,
        greeting: typeof body.greeting === "string" && body.greeting !== "" ? body.greeting : null,
        color: typeof body.color === "string" ? body.color.toLowerCase() : null,
        sources: body.sources === "chosen" ? "chosen" : "all",
        source_ids: Array.isArray(body.source_ids) ? body.source_ids.map(Number) : [],
        origins,
        hosted_page: body.hosted_page !== false,
        monthly_limit: typeof body.monthly_limit === "number" ? body.monthly_limit : null,
        public_key: previous.public_key ?? `cc_${randomBytes(24).toString("base64url")}`,
      });
      return ok(viewOf(space));
    }
    if (call.path === "/customer-chat/key" && call.method === "POST") {
      const previous = chats.get(space);
      if (previous === undefined) return refuse(409, "Conflict", { reason: "not_set_up" });
      chats.set(space, { ...previous, public_key: `cc_${randomBytes(24).toString("base64url")}` });
      return ok(viewOf(space));
    }
    if (call.path === "/customer-chat/conversations" && call.method === "GET") {
      const page = Math.max(1, Number(call.query.get("page") ?? "1"));
      const size = Math.min(50, Math.max(1, Number(call.query.get("size") ?? "10")));
      const mineAll = conversations.filter((one) => one.space === space);
      // The list in data and the page in pagination, like the backend
      return {
        status: 200,
        body: {
          ...envelope(200, "Success", mineAll.slice((page - 1) * size, page * size).map(summaryOf)),
          pagination: {
            total: mineAll.length,
            page,
            size,
            total_pages: Math.ceil(mineAll.length / size),
          },
        },
      };
    }
    const one = /^\/customer-chat\/conversations\/([^/]+)$/.exec(call.path);
    if (one !== null) {
      const found = conversations.find((row) => row.id === one[1] && row.space === space);
      if (found === undefined) return notFound();
      if (call.method === "GET")
        return ok({
          ...summaryOf(found),
          email: found.email,
          email_date: found.email_date,
          messages: found.turns,
        });
      if (call.method === "DELETE") {
        conversations = conversations.filter((row) => row !== found);
        return ok({ id: found.id, deleted: true });
      }
    }
    return null;
  };

  return {
    control: "customer-chat",
    setup: (body) => {
      if (typeof body.on === "boolean") on = body.on;
      if (typeof body.plan === "boolean") planIncluded = body.plan;
      if (Array.isArray(body.files)) files = body.files as typeof files;
      return {
        chats: Object.fromEntries(chats),
        conversations: conversations.map((one) => ({ ...summaryOf(one), email: one.email })),
      };
    },
    reset: () => {
      on = false;
      planIncluded = true;
      files = [
        { id: 1, name: "menu.pdf", ready: true },
        { id: 2, name: "hours.md", ready: true },
      ];
      chats.clear();
      conversations = [];
    },
    modules: () => (on ? ["customer_chat"] : []),
    permissions: (user, organizationId) =>
      on &&
      user.tenancy === "multi" &&
      organizationId !== null &&
      manages(user, organizationId, null)
        ? [{ key: PERMISSION, scope: "all" as const }]
        : [],
    publicRoute,
    route,
  };
}
