import { WEB_CREDITS, type Kind, type Use } from "./ai-knowledge";
import type { Call, Reply } from "./platform";

/**
 * The chat of the AI in the mock backend (phase 3, step 3), answered as the real one does: the pieces a person finds
 * (`GET /ai/features`), my conversations (list, read, rename, delete), the live answer of `POST /ai/chat` and of
 * `POST /ai/conversations/:id/regenerate` (Server-Sent Events: `start`, `delta`, `done`), "Stop" (what was written is
 * kept, as `stopped`, and charged 1 credit), "useful / not useful" and its reasons. `chat` of `/__ai` makes the next
 * questions refused by a monthly cap of the company (`cap`) or written slowly (`slow`, to press "Stop"). Step 4: a
 * question with `sources: true` that says "nothing" finds nothing (`no_sources`: no model, nothing stored), and the
 * files attached to a conversation (`/ai/conversations/:id/attachments`, ready the second time they are listed).
 * Step 4b: how full a conversation is (`/ai/conversations/:id/context`) and its summary (`/summarize`, and by itself
 * before a question near the limit); `context` of `/__ai` makes each message weigh `small` (150 tokens) or `big` (900),
 * or every question too big (`full`, 409). Step 4c: a question uses what the company and the person chose (`use`, from
 * the knowledge of the mock): only the files and "nothing" finds nothing; with the general knowledge, "nothing" answers
 * without citing a file ("Not in your files"); with the web, the answer cites a page and costs 1 credit more. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY ai rule",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const notFound: Reply = { status: 404, body: envelope(404, "Not Found", null) };

/** The answer of the mock: one source cited, so the citations show. */
const ANSWER = [
  "Sealed products ",
  "can be returned ",
  "within **7 days** [1]. ",
  "Fresh bread has no returns.",
];
const AGAIN = ["Another answer: ", "sealed products ", "have **7 days** [1]."];
const SLOW = Array.from(
  { length: 40 },
  (_, index) => `Line ${String(index + 1)} of a long answer. `,
);
interface Citation {
  n: number;
  title: string;
  source: string;
  excerpt: string;
  from_agency: boolean;
  attachment: boolean;
  web: boolean;
  url: string | null;
}
const CITATIONS: Citation[] = [
  {
    n: 1,
    title: "Returns policy",
    source: "returns.pdf",
    excerpt: "Sealed products may be returned within 7 days with the receipt.",
    from_agency: false,
    attachment: false,
    web: false,
    url: null,
  },
];
/** 4c: the answer without the files, the one that is not in them, and the result of the web it cites. */
const GENERAL = ["Sealed products ", "are usually returned ", "within a week."];
const NOT_IN_FILES = [
  "Your files say nothing ",
  "about the weather, ",
  "but spring is usually mild.",
];
const webCitation = (n: number): Citation => ({
  n,
  title: "Return rules for shops",
  source: "example.com",
  excerpt: "Most shops accept returns within 14 days.",
  from_agency: false,
  attachment: false,
  web: true,
  url: "https://example.com/returns",
});

interface Attachment {
  id: number;
  source: string;
  title: string;
  status: "queued" | "indexed";
  char_count: number;
}

interface Message {
  id: number;
  role: "user" | "assistant";
  kind: "message" | "stopped" | "replaced";
  content: string;
  credits: number;
  /** What the model read and wrote (3.1.16): a question reads nothing; an answer, the question with its history. */
  usage: { input_tokens: number; output_tokens: number; total_tokens: number };
  citations: Citation[];
  feedback: { useful: boolean; reason: string | null } | null;
  knowledge: Kind[];
}
interface Summary {
  text: string;
  until_message_id: number;
  credits: number;
  date: string;
}
interface Conversation {
  id: string;
  owner: string;
  title: string;
  updated: string;
  messages: Message[];
  summary: Summary | null;
}

/** 4b: the room of the model of the mock: a window of 8192 tokens, 1024 kept for the answer. */
const WINDOW = 8192;
const RESERVED = 1024;
const ROOM = WINDOW - RESERVED;
const INSTRUCTIONS = 120;
const SUMMARY_TOKENS = 200;
const SUMMARY_AT = 80;
const KEEP = 4;
const SUMMARY_CREDITS = 2;

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

export function createAiChatMock() {
  let mode: "ok" | "cap" | "slow" = "ok";
  let weight: "small" | "big" | "full" = "small";
  let nextId = 1;
  let nextConversation = 1;
  const conversations = new Map<string, Conversation>();
  const attachments = new Map<string, Attachment[]>();
  let nextAttachment = 1;

  const reset = () => {
    mode = "ok";
    weight = "small";
    nextId = 1;
    nextConversation = 1;
    nextAttachment = 1;
    conversations.clear();
    attachments.clear();
  };

  const rowOf = (item: Conversation) => ({
    id: item.id,
    title: item.title,
    updated_date: item.updated,
  });
  const shown = (item: Conversation) => ({
    ...rowOf(item),
    read_only: false,
    messages: item.messages.filter((message) => message.kind !== "replaced"),
    summary: item.summary,
  });

  /** The messages the model still reads whole: the ones after the summary. */
  const pending = (item: Conversation) =>
    item.messages.filter(
      (message) =>
        message.kind !== "replaced" &&
        (item.summary === null || message.id > item.summary.until_message_id),
    );
  const contextOf = (item: Conversation) => {
    const perMessage = weight === "big" ? 900 : 150;
    const messages = pending(item);
    const summary = item.summary === null ? 0 : SUMMARY_TOKENS;
    const used = INSTRUCTIONS + summary + messages.length * perMessage;
    const left = messages.length - KEEP;
    return {
      conversation_id: item.id,
      tier: "standard",
      window: WINDOW,
      reserved: RESERVED,
      room: ROOM,
      used,
      percent: Math.min(100, Math.round((used / ROOM) * 100)),
      parts: {
        system: 0,
        instructions: INSTRUCTIONS,
        summary,
        messages: used - INSTRUCTIONS - summary,
      },
      messages: messages.length,
      summarizable: left >= 2 ? left : 0,
      summary_at: SUMMARY_AT,
      auto_summary: true,
      summary_credits_estimate: SUMMARY_CREDITS,
      summary: item.summary,
    };
  };
  /** "Summarize and go on": everything but the last KEEP messages becomes the summary. Null: nothing to summarize. */
  const summarize = (item: Conversation): Summary | null => {
    const messages = pending(item);
    if (messages.length - KEEP < 2) return null;
    const last = messages[messages.length - KEEP - 1];
    if (last === undefined) return null;
    item.summary = {
      text: "The person asked about the returns of sealed products: 7 days with the receipt.",
      until_message_id: last.id,
      credits: (item.summary?.credits ?? 0) + SUMMARY_CREDITS,
      date: new Date().toISOString(),
    };
    return item.summary;
  };
  const message = (
    role: Message["role"],
    content: string,
    kind: Message["kind"] = "message",
    credits = 0,
    extra: { citations?: Citation[]; knowledge?: Kind[] } = {},
  ): Message => ({
    id: nextId++,
    role,
    kind,
    content,
    credits,
    usage:
      role === "assistant" && credits > 0
        ? { input_tokens: 120, output_tokens: content.length, total_tokens: 120 + content.length }
        : { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
    citations:
      extra.citations ?? (role === "assistant" && content.includes("[1]") ? CITATIONS : []),
    feedback: null,
    knowledge: extra.knowledge ?? [],
  });

  /** A live answer: [save] keeps it when it ends, with what was written and whether it was stopped. */
  const live = (
    conversationId: string,
    pieces: string[],
    credits: number,
    save: (text: string, stopped: boolean) => Message,
    summary: Summary | null = null,
    webCredits = 0,
  ): Reply => {
    const text = pieces.join("");
    const written: string[] = [sse("start", { conversation_id: conversationId })];
    for (const piece of pieces) written.push(sse("delta", { text: piece }));
    return {
      status: 200,
      body: null,
      stream: {
        delayMs: mode === "slow" ? 250 : 15,
        pieces: written,
        // The last piece is `done`, written once the answer is saved (as the backend does)
        last: () => {
          const answer = save(text, false);
          return sse("done", {
            conversation_id: conversationId,
            message_id: answer.id,
            answer: text,
            finish_reason: "stop",
            credits,
            usage: answer.usage,
            citations: answer.citations,
            summary,
            knowledge: answer.knowledge,
            web_credits: webCredits,
          });
        },
        closed: (count: number) => {
          // `start` is the first piece: the deltas written are the rest
          save(pieces.slice(0, Math.max(0, count - 1)).join(""), true);
        },
      },
    };
  };

  /** The sources had nothing: only `done`, no model, nothing stored nor charged. */
  const nothingFound = (conversationId: string | null, knowledge: Kind[]): Reply => ({
    status: 200,
    body: null,
    stream: {
      delayMs: 15,
      pieces: [],
      last: () =>
        sse("done", {
          conversation_id: conversationId,
          message_id: null,
          answer: "The sources have nothing about this question.",
          finish_reason: "no_sources",
          credits: 0,
          usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
          citations: [],
          grounded: false,
          knowledge,
          web_credits: knowledge.includes("web") ? WEB_CREDITS : 0,
        }),
    },
  });

  /** The files of one of my conversations: `/ai/conversations/:id/attachments[/:aid[/save]]`. */
  const attached = (call: Call, item: Conversation, rest: string): Reply | null => {
    const { method, body } = call;
    const list = attachments.get(item.id) ?? [];
    attachments.set(item.id, list);
    if (rest === "" && method === "GET") {
      const shown = list.map((entry) => ({ ...entry }));
      // Read once while it is being prepared, then ready
      for (const entry of list) entry.status = "indexed";
      return ok(shown);
    }
    if (rest === "" && method === "POST") {
      if (list.length >= 5) return { status: 409, body: envelope(409, "Conflict", null) };
      const name =
        typeof body.title === "string"
          ? body.title
          : typeof body.source === "string"
            ? body.source
            : "file";
      const text = typeof body.text === "string" ? body.text : "";
      const entry: Attachment = {
        id: nextAttachment++,
        source: name,
        title: name,
        status: "queued",
        char_count: text.length > 0 ? text.length : 6200,
      };
      list.unshift(entry);
      return ok({ conversation_id: item.id, ...entry });
    }
    const one = /^\/(\d+)(\/save)?$/.exec(rest);
    const at = one === null ? -1 : list.findIndex((entry) => entry.id === Number(one[1]));
    if (one === null || at < 0) return notFound;
    if (
      (method === "DELETE" && one[2] === undefined) ||
      (method === "POST" && one[2] === "/save")
    ) {
      list.splice(at, 1);
      return ok(method === "DELETE" ? { id: Number(one[1]), deleted: true } : { moved: true });
    }
    return null;
  };

  /** 4c: the kinds a question used, as the backend lists them. */
  const usedOf = (use: Use): Kind[] =>
    (["sources", "general", "web"] as const).filter((kind) => use[kind]);

  const ask = (owner: string, body: Record<string, unknown>, use: Use): Reply => {
    if (mode === "cap") {
      const next = new Date();
      next.setUTCMonth(next.getUTCMonth() + 1, 1);
      return {
        status: 402,
        body: envelope(402, "Payment Required", {
          reason: "credit_cap",
          cap: "wallet",
          source: "wallet",
          limit: 100,
          used: 100,
          resets_at: next.toISOString(),
        }),
      };
    }
    const text = typeof body.message === "string" ? body.message.trim() : "";
    if (text === "")
      return { status: 400, body: envelope(400, "Bad Request", { field: "message" }) };
    const nothing = text.toLowerCase().includes("nothing");
    if (use.sources && !use.general && nothing)
      return nothingFound(
        typeof body.conversation_id === "string" ? body.conversation_id : null,
        usedOf(use),
      );
    let item =
      typeof body.conversation_id === "string"
        ? conversations.get(body.conversation_id)
        : undefined;
    if (typeof body.conversation_id === "string" && (item === undefined || item.owner !== owner))
      return notFound;
    if (item === undefined) {
      item = {
        id: `conv-${String(nextConversation++)}`,
        owner,
        title: text.slice(0, 80),
        updated: new Date().toISOString(),
        messages: [],
        summary: null,
      };
      conversations.set(item.id, item);
    }
    const conversation = item;
    if (weight === "full")
      return {
        status: 409,
        body: envelope(409, "Conflict", { reason: "The conversation is full" }),
      };
    // Near the limit the older messages are summarized first, as the backend does
    const measured = contextOf(conversation);
    const perMessage = weight === "big" ? 900 : 150;
    const made =
      measured.used + perMessage * 2 > (ROOM * SUMMARY_AT) / 100 ? summarize(conversation) : null;
    // What the answer says and cites: the files ([1]), the model alone, and the web after the files
    const base = mode === "slow" ? SLOW : nothing ? NOT_IN_FILES : use.sources ? ANSWER : GENERAL;
    const cited = !nothing && use.sources && mode !== "slow" ? CITATIONS : [];
    const web = use.web && mode !== "slow" ? webCitation(cited.length + 1) : null;
    const pieces =
      web === null ? base : [...base, ` Most shops give **14 days** [${String(web.n)}].`];
    const citations = web === null ? cited : [...cited, web];
    const extra = web === null ? 0 : WEB_CREDITS;
    return live(
      conversation.id,
      pieces,
      3 + extra,
      (answer, stopped) => {
        // The question first, as the backend keeps them: the ids go in the order of the conversation
        const question = message("user", text);
        const stored = message(
          "assistant",
          answer,
          stopped ? "stopped" : "message",
          stopped ? 1 : 3 + extra,
          { citations: stopped ? [] : citations, knowledge: usedOf(use) },
        );
        conversation.messages.push(question, stored);
        conversation.updated = new Date().toISOString();
        return stored;
      },
      made,
      extra,
    );
  };

  const again = (conversation: Conversation, use: Use): Reply => {
    const last = conversation.messages.filter((item) => item.kind !== "replaced").at(-1);
    if (last?.role !== "assistant")
      return { status: 400, body: envelope(400, "Bad Request", { field: "regenerate" }) };
    const question = conversation.messages.filter((item) => item.role === "user").at(-1);
    if (use.sources && !use.general && question?.content.toLowerCase().includes("nothing"))
      return nothingFound(conversation.id, usedOf(use));
    return live(conversation.id, mode === "slow" ? SLOW : AGAIN, 2, (answer, stopped) => {
      const stored = message(
        "assistant",
        answer,
        stopped ? "stopped" : "message",
        stopped ? 1 : 2,
        {
          knowledge: usedOf(use),
        },
      );
      last.kind = "replaced";
      conversation.messages.push(stored);
      return stored;
    });
  };

  /** [use]: what a question of the chat or "Another answer" uses (4c). */
  const route = (call: Call, owner: string, use: Use): Reply | null => {
    const { method, path, body } = call;
    if (method === "GET" && path === "/ai/features")
      return ok({
        plan: "free",
        features: {
          chat: "on",
          attachments: "on",
          agents: "not_in_plan",
          complete: "on",
          search: "on",
          share: "on",
          feedback: "on",
          instructions: "on",
        },
        search_mode: "keywords",
        by_plan: [],
        free_plan_paid_models: "packs",
      });
    if (method === "GET" && path === "/ai/feedback/options")
      return ok({ reasons: ["incorrect", "incomplete", "other"], max_comment_chars: 1000 });
    if (method === "POST" && path === "/ai/chat") return ask(owner, body, use);
    if (method === "POST" && path === "/ai/conversations") {
      const item: Conversation = {
        id: `conv-${String(nextConversation++)}`,
        owner,
        title: typeof body.title === "string" ? body.title.slice(0, 200) : "",
        updated: new Date().toISOString(),
        messages: [],
        summary: null,
      };
      conversations.set(item.id, item);
      return ok(rowOf(item));
    }
    const files = /^\/ai\/conversations\/([^/]+)\/attachments(.*)$/.exec(path);
    if (files !== null) {
      const item = conversations.get(files[1] ?? "");
      if (item === undefined || item.owner !== owner) return notFound;
      return attached(call, item, files[2] ?? "");
    }
    if (method === "GET" && path === "/ai/conversations") {
      const mine = [...conversations.values()].filter((item) => item.owner === owner).reverse();
      return {
        status: 200,
        body: {
          ...envelope(200, "Success", mine.map(rowOf)),
          pagination: { total: mine.length, page: 1, size: 50, total_pages: 1 },
        },
      };
    }
    const one =
      /^\/ai\/conversations\/([^/]+)(\/regenerate|\/context|\/summarize|\/messages\/(\d+)\/feedback)?$/.exec(
        path,
      );
    if (one === null) return null;
    const item = conversations.get(one[1] ?? "");
    if (item === undefined || item.owner !== owner) return notFound;
    if (one[2] === "/regenerate" && method === "POST") return again(item, use);
    if (one[2] === "/context" && method === "GET") return ok(contextOf(item));
    if (one[2] === "/summarize" && method === "POST") {
      const made = summarize(item);
      if (made === null)
        return {
          status: 409,
          body: envelope(409, "Conflict", { reason: "Nothing to summarize yet" }),
        };
      return ok({
        until_message_id: made.until_message_id,
        credits: SUMMARY_CREDITS,
        context: contextOf(item),
      });
    }
    if (one[3] !== undefined) {
      const target = item.messages.find(
        (entry) => entry.id === Number(one[3]) && entry.role === "assistant",
      );
      if (target === undefined) return notFound;
      target.feedback =
        method === "DELETE"
          ? null
          : {
              useful: body.useful === true,
              reason: typeof body.reason === "string" ? body.reason : null,
            };
      return ok(null);
    }
    if (method === "GET") return ok(shown(item));
    if (method === "PATCH" && typeof body.title === "string") {
      item.title = body.title;
      return ok(rowOf(item));
    }
    if (method === "DELETE") {
      conversations.delete(item.id);
      return ok(null);
    }
    return null;
  };

  /** `chat` of `/__ai`: `ok`, `cap` or `slow`; `context`: `small`, `big` or `full` (4b). */
  const control = (body: Record<string, unknown>) => {
    if (body.chat === "ok" || body.chat === "cap" || body.chat === "slow") mode = body.chat;
    if (body.context === "small" || body.context === "big" || body.context === "full")
      weight = body.context;
    return { chat: mode, context: weight };
  };

  return { reset, route, control };
}
