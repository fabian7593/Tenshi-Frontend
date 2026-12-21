import type { FeatureMock, FeatureMockCall, FeatureMockContext } from "./feature-mocks";
import type { Reply } from "./platform";

/**
 * Phase 4 (spec 130, 5.9): the memory across conversations in the mock backend, as Tenshi answers it: `/ai/memory` (mine
 * in the company entered), one memory, all of them, my switch (off until I turn it on), the switch of a chat, what an
 * answer kept, and the switch of the company (`ai.knowledge`). `POST /__memory` turns it on for a test (`on`, `mode`,
 * `person`, `company`, `items`, `answers`); off by default, so the other suites see the app without it. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY memory",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, reason: string | null): Reply => ({
  status,
  body: envelope(status, "Refused", reason === null ? null : { reason }),
});

const MAX_ITEMS = 50;
const MAX_CHARS = 300;
/** As the backend: secrets, numbers, emails and health are never kept (a few words are enough for the tests). */
const SENSITIVE = /password|contraseña|\d{8,}|@|diagnos|medication/i;

interface Memory {
  id: number;
  text: string;
  source: "asked" | "automatic" | "edited";
  created_date: string;
  updated_date: string;
}
/** What the automatic mode keeps from one answer, once the chat has asked [polls] times. */
interface Looked {
  owner: string;
  polls: number;
  credits: number;
  texts: string[];
  saved: { id: number; text: string; source: string }[];
}

export function createAiMemoryMock(): FeatureMock {
  let on = false;
  /** off: the mode of the platform is off (the permission stays, every call answers 404). */
  let mode: "off" | "explicit" | "automatic" = "explicit";
  let nextId = 1;
  /** Mine in one company: `<company or ->:<email>`. */
  const memories = new Map<string, Memory[]>();
  const people = new Set<string>();
  const companiesOff = new Set<string>();
  const privateChats = new Set<string>();
  const answers = new Map<number, Looked>();

  const ownerOf = (who: FeatureMockContext) => `${who.organizationId ?? "-"}:${who.user.email}`;
  const listOf = (owner: string): Memory[] => {
    const list = memories.get(owner) ?? [];
    memories.set(owner, list);
    return list;
  };
  const companyOn = (who: FeatureMockContext) =>
    who.organizationId === null || !companiesOff.has(who.organizationId);
  const active = (who: FeatureMockContext) => people.has(ownerOf(who)) && companyOn(who);
  const keep = (owner: string, text: string, source: Memory["source"]): Memory | null => {
    const list = listOf(owner);
    const same = list.find((item) => item.text.toLowerCase() === text.toLowerCase());
    if (same !== undefined) return same;
    if (list.length >= MAX_ITEMS) return null;
    const now = new Date().toISOString();
    const item: Memory = { id: nextId++, text, source, created_date: now, updated_date: now };
    list.unshift(item);
    return item;
  };
  /** 400 with its reason when [raw] cannot be kept; else the clean text. */
  const checked = (raw: unknown): string | Reply => {
    const text = typeof raw === "string" ? raw.trim() : "";
    if (text === "") return refuse(400, "required");
    if (text.length > MAX_CHARS) return refuse(400, "too_long");
    if (SENSITIVE.test(text)) return refuse(400, "sensitive");
    return text;
  };

  const view = (who: FeatureMockContext, conversationId: string | null) => ({
    mode,
    active: active(who),
    person: { enabled: people.has(ownerOf(who)) },
    company:
      who.organizationId === null
        ? null
        : { enabled: companyOn(who), can_edit: who.can("ai.knowledge") },
    chat:
      conversationId === null
        ? null
        : {
            conversation_id: conversationId,
            private: privateChats.has(`${who.user.email}:${conversationId}`),
          },
    limits: { max_items: MAX_ITEMS, max_chars_per_item: MAX_CHARS, max_chars_in_prompt: 2000 },
    count: listOf(ownerOf(who)).length,
    items: listOf(ownerOf(who)),
  });
  const flag = (value: unknown): boolean | null => (typeof value === "boolean" ? value : null);

  const route = (call: FeatureMockCall, who: FeatureMockContext): Reply | null => {
    const { method, path, body, query } = call;
    if (path !== "/ai/memory" && !path.startsWith("/ai/memory/")) return null;
    if (!on || mode === "off") return refuse(404, "memory_off");
    const owner = ownerOf(who);
    if (path === "/ai/memory/company") {
      if (!who.can("ai.knowledge")) return refuse(403, null);
      if (who.organizationId === null) return refuse(409, "no_company");
      if (method === "PUT") {
        const enabled = flag(body.enabled);
        if (enabled === null) return refuse(400, null);
        if (enabled) companiesOff.delete(who.organizationId);
        else companiesOff.add(who.organizationId);
      } else if (method !== "GET") return null;
      return ok({ mode, enabled: companyOn(who), can_edit: true });
    }
    // `ai.memory` is given to everybody while the mock is on (permissions below)
    if (path === "/ai/memory") {
      if (method === "GET") return ok(view(who, query.get("conversation_id")));
      if (method === "DELETE") {
        const deleted = listOf(owner).length;
        memories.set(owner, []);
        return ok({ deleted });
      }
      if (method !== "POST") return null;
      if (!active(who)) return refuse(409, "memory_off");
      const text = checked(body.text);
      if (typeof text !== "string") return text;
      const kept = keep(owner, text, "asked");
      return kept === null ? refuse(409, "full") : ok(kept);
    }
    if (path === "/ai/memory/switch" && method === "PUT") {
      const enabled = flag(body.enabled);
      if (enabled === null) return refuse(400, null);
      if (enabled) people.add(owner);
      else people.delete(owner);
      return ok({ enabled });
    }
    const chat = /^\/ai\/memory\/chats\/([A-Za-z0-9-]{1,36})$/.exec(path);
    if (chat !== null && method === "PUT") {
      const value = flag(body.private);
      if (value === null) return refuse(400, null);
      const key = `${who.user.email}:${chat[1] ?? ""}`;
      if (value) privateChats.add(key);
      else privateChats.delete(key);
      return ok({ conversation_id: chat[1], private: value });
    }
    const answer = /^\/ai\/memory\/answers\/(\d+)$/.exec(path);
    if (answer !== null && method === "GET") {
      const messageId = Number(answer[1]);
      const looked = answers.get(messageId);
      if (looked === undefined || looked.owner !== owner) return refuse(404, null);
      if (looked.polls > 0) looked.polls -= 1;
      if (looked.polls === 0 && looked.saved.length === 0 && looked.texts.length > 0) {
        looked.saved = looked.texts.flatMap((text) => {
          const kept = keep(owner, text, "automatic");
          return kept === null ? [] : [{ id: kept.id, text: kept.text, source: kept.source }];
        });
        looked.texts = [];
      }
      return ok({
        message_id: messageId,
        pending: looked.polls > 0,
        credits: looked.polls > 0 ? 0 : looked.credits,
        saved: looked.saved,
      });
    }
    const one = /^\/ai\/memory\/(\d+)$/.exec(path);
    if (one === null) return null;
    const list = listOf(owner);
    const item = list.find((memory) => memory.id === Number(one[1]));
    // Another person's memory answers as one that does not exist
    if (item === undefined) return refuse(404, null);
    if (method === "DELETE") {
      memories.set(
        owner,
        list.filter((memory) => memory !== item),
      );
      return ok({ id: item.id, deleted: true });
    }
    if (method !== "PUT") return null;
    const text = checked(body.text);
    if (typeof text !== "string") return text;
    item.text = text;
    item.source = "edited";
    item.updated_date = new Date().toISOString();
    return ok(item);
  };

  /**
   * `/__memory`: `on`; `mode` (off, explicit, automatic); `person` (the emails whose memory is on, in the company of
   * `organization`, or without one); `companyOff` (the companies that turned it off); `items` (memories of one person:
   * `{ email, organization, texts }`); `answers` (what the automatic mode keeps from an answer: `{ messageId, email,
   * organization, polls, credits, texts }`).
   */
  const setup = (body: Record<string, unknown>) => {
    if (typeof body.on === "boolean") on = body.on;
    if (body.mode === "off" || body.mode === "explicit" || body.mode === "automatic")
      mode = body.mode;
    const space = (value: unknown) => (typeof value === "string" ? value : "-");
    const strings = (value: unknown) =>
      Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
    if (Array.isArray(body.person))
      for (const one of body.person as Record<string, unknown>[])
        people.add(`${space(one.organization)}:${String(one.email)}`);
    for (const company of strings(body.companyOff)) companiesOff.add(company);
    if (Array.isArray(body.items))
      for (const one of body.items as Record<string, unknown>[])
        for (const text of strings(one.texts).reverse())
          keep(`${space(one.organization)}:${String(one.email)}`, text, "asked");
    if (Array.isArray(body.answers))
      for (const one of body.answers as Record<string, unknown>[])
        answers.set(Number(one.messageId), {
          owner: `${space(one.organization)}:${String(one.email)}`,
          polls: typeof one.polls === "number" ? one.polls : 1,
          credits: typeof one.credits === "number" ? one.credits : 0,
          texts: strings(one.texts),
          saved: [],
        });
    return { ok: true };
  };

  return {
    control: "memory",
    setup,
    reset: () => {
      on = false;
      mode = "explicit";
      nextId = 1;
      memories.clear();
      people.clear();
      companiesOff.clear();
      privateChats.clear();
      answers.clear();
    },
    modules: () => [],
    // As the backend: the members and the owner keep their own memory
    permissions: () => (on ? [{ key: "ai.memory", scope: "own" as const }] : []),
    route,
  };
}
