import type { Call, Reply } from "./platform";

/**
 * The chat of the AI in the mock backend (phase 3, step 3), answered as the real one does: the pieces a person finds
 * (`GET /ai/features`), my conversations (list, read, rename, delete), the live answer of `POST /ai/chat` and of
 * `POST /ai/conversations/:id/regenerate` (Server-Sent Events: `start`, `delta`, `done`), "Stop" (what was written is
 * kept, as `stopped`, and charged 1 credit), "useful / not useful" and its reasons. `chat` of `/__ai` makes the next
 * questions refused by a monthly cap of the company (`cap`) or written slowly (`slow`, to press "Stop"). Step 4: a
 * question with `sources: true` that says "nothing" finds nothing (`no_sources`: no model, nothing stored), and the
 * files attached to a conversation (`/ai/conversations/:id/attachments`, ready the second time they are listed).
 * Test-only.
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
const CITATIONS = [
  {
    n: 1,
    title: "Returns policy",
    source: "returns.pdf",
    excerpt: "Sealed products may be returned within 7 days with the receipt.",
    from_agency: false,
    attachment: false,
  },
];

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
  citations: typeof CITATIONS;
  feedback: { useful: boolean; reason: string | null } | null;
}
interface Conversation {
  id: string;
  owner: string;
  title: string;
  updated: string;
  messages: Message[];
}

const sse = (event: string, data: unknown) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

export function createAiChatMock() {
  let mode: "ok" | "cap" | "slow" = "ok";
  let nextId = 1;
  let nextConversation = 1;
  const conversations = new Map<string, Conversation>();
  const attachments = new Map<string, Attachment[]>();
  let nextAttachment = 1;

  const reset = () => {
    mode = "ok";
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
  });
  const message = (
    role: Message["role"],
    content: string,
    kind: Message["kind"] = "message",
    credits = 0,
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
    citations: role === "assistant" && content.includes("[1]") ? CITATIONS : [],
    feedback: null,
  });

  /** A live answer: [save] keeps it when it ends, with what was written and whether it was stopped. */
  const live = (
    conversationId: string,
    pieces: string[],
    credits: number,
    save: (text: string, stopped: boolean) => Message,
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
  const nothingFound = (conversationId: string | null): Reply => ({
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

  const ask = (owner: string, body: Record<string, unknown>): Reply => {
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
    if (body.sources === true && text.toLowerCase().includes("nothing"))
      return nothingFound(typeof body.conversation_id === "string" ? body.conversation_id : null);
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
      };
      conversations.set(item.id, item);
    }
    const conversation = item;
    return live(conversation.id, mode === "slow" ? SLOW : ANSWER, 3, (answer, stopped) => {
      const stored = message("assistant", answer, stopped ? "stopped" : "message", stopped ? 1 : 3);
      conversation.messages.push(message("user", text), stored);
      conversation.updated = new Date().toISOString();
      return stored;
    });
  };

  const again = (conversation: Conversation): Reply => {
    const last = conversation.messages.filter((item) => item.kind !== "replaced").at(-1);
    if (last?.role !== "assistant")
      return { status: 400, body: envelope(400, "Bad Request", { field: "regenerate" }) };
    return live(conversation.id, mode === "slow" ? SLOW : AGAIN, 2, (answer, stopped) => {
      const stored = message("assistant", answer, stopped ? "stopped" : "message", stopped ? 1 : 2);
      last.kind = "replaced";
      conversation.messages.push(stored);
      return stored;
    });
  };

  const route = (call: Call, owner: string): Reply | null => {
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
    if (method === "POST" && path === "/ai/chat") return ask(owner, body);
    if (method === "POST" && path === "/ai/conversations") {
      const item: Conversation = {
        id: `conv-${String(nextConversation++)}`,
        owner,
        title: typeof body.title === "string" ? body.title.slice(0, 200) : "",
        updated: new Date().toISOString(),
        messages: [],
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
    const one = /^\/ai\/conversations\/([^/]+)(\/regenerate|\/messages\/(\d+)\/feedback)?$/.exec(
      path,
    );
    if (one === null) return null;
    const item = conversations.get(one[1] ?? "");
    if (item === undefined || item.owner !== owner) return notFound;
    if (one[2] === "/regenerate" && method === "POST") return again(item);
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

  /** `chat` of `/__ai`: `ok`, `cap` or `slow`. */
  const control = (body: Record<string, unknown>) => {
    if (body.chat === "ok" || body.chat === "cap" || body.chat === "slow") mode = body.chat;
    return { chat: mode };
  };

  return { reset, route, control };
}
