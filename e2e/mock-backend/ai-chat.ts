import { WEB_CREDITS, type Kind, type Use } from "./ai-knowledge";
import { createAiSharingMock } from "./ai-sharing";
import { fileReply } from "./ai-sources";
import type { Call, Reply } from "./platform";
import { queryOf } from "./reports";

/**
 * The chat of the AI in the mock backend (phase 3, step 3), answered as the real one does: the pieces a person finds
 * (`GET /ai/features`), my conversations (list, read, rename, delete), the live answer of `POST /ai/chat` and of
 * `POST /ai/conversations/:id/regenerate` (Server-Sent Events: `start`, `delta`, `done`), "Stop"
 * (`/ai/conversations/:id/stop`: what was written is kept, as `stopped`, and charged 1 credit; a person who only leaves
 * finds the whole answer, and meanwhile the conversation says `answering` and the same question is refused, 409), "useful / not useful" and its reasons. `chat` of `/__ai` makes the next
 * questions refused by a monthly cap of the company (`cap`) or written slowly (`slow`, to press "Stop"). Step 4: a
 * question with `sources: true` that says "nothing" finds nothing (`no_sources`: no model, nothing stored), and the
 * files attached to a conversation (`/ai/conversations/:id/attachments`, ready the second time they are listed).
 * Step 4b: how full a conversation is (`/ai/conversations/:id/context`) and its summary (`/summarize`, and by itself
 * before a question near the limit); `context` of `/__ai` makes each message weigh `small` (150 tokens) or `big` (900),
 * or every question too big (`full`, 409). Step 4c: a question uses what the company and the person chose (`use`, from
 * the knowledge of the mock): only the files and "nothing" finds nothing; with the general knowledge, "nothing" answers
 * without citing a file ("Not in your files"); with the web, the answer cites a page and costs 1 credit more. Step 5b: a
 * question that uses the app and says "team" reads the members (`tool` events and `tools` of the answer); one with an
 * email wants to invite it, so it becomes a run that waits for its approval in the conversation. Step 7: sharing one is in
 * `ai-sharing.ts`; a question that says "attached" cites the file attached to the conversation. Test-only.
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
  document_id?: number;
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

/** Step 7: the passage of a file attached, which only its owner may read. */
const citationOfFile = (file: Attachment): Citation => ({
  n: 1,
  document_id: file.id,
  title: file.title,
  source: file.source,
  excerpt: "PRIVATE passage of the file of its owner.",
  from_agency: false,
  attachment: true,
  web: false,
  url: null,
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
  kind: "message" | "stopped" | "replaced" | "run_pause" | "run_decision";
  content: string;
  credits: number;
  /** What the model read and wrote (3.1.16): a question reads nothing; an answer, the question with its history. */
  usage: { input_tokens: number; output_tokens: number; total_tokens: number };
  citations: Citation[];
  feedback: { useful: boolean; reason: string | null } | null;
  knowledge: Kind[];
  tools: ToolCall[];
  unconfirmed: boolean;
  run_id: string | null;
  /** 5c: the task a question came from. */
  task: { title: string; values: { label: string; value: string }[] } | null;
  cards: Card[];
}
/** Step 6: what an answer shows besides its text (a chart: its query, never its numbers). */
interface Card {
  kind: string;
  data: unknown;
}
const CHART_OF_CHAT = queryOf({
  dataset: "members",
  title: "People who joined each month",
  measures: ["count"],
  groups: ["joined:month"],
});
interface ToolCall {
  name: string;
  status: string;
}
/** 5b: what the chat asks of the runs of the mock. */
export interface ChatRuns {
  startChat: (
    owner: string,
    conversationId: string,
    task: string,
    onAnswer: (answer: string, tool: ToolCall) => void,
  ) => { id: string };
  ofConversation: (conversationId: string) => unknown[];
}
interface Summary {
  text: string;
  until_message_id: number;
  credits: number;
  date: string;
}
export interface Conversation {
  id: string;
  owner: string;
  title: string;
  updated: string;
  messages: Message[];
  summary: Summary | null;
  /** The question it is answering now, and whether the person asked to stop it. */
  asking?: string | null;
  stop?: boolean;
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

const EMAIL = /[^\s@]+@[^\s@]+\.[^\s@]+/;

export function createAiChatMock(runs: ChatRuns) {
  let mode: "ok" | "cap" | "slow" = "ok";
  let weight: "small" | "big" | "full" = "small";
  let nextId = 1;
  let nextConversation = 1;
  const conversations = new Map<string, Conversation>();
  const attachments = new Map<string, Attachment[]>();
  let nextAttachment = 1;
  // 5c: the questions written by a task, by their text
  const tasksByText = new Map<string, NonNullable<Message["task"]>>();
  const keepTask = (text: string, used: Record<string, unknown>) => {
    tasksByText.set(text, used as NonNullable<Message["task"]>);
  };

  const reset = () => {
    sharing.reset();
    mode = "ok";
    weight = "small";
    nextId = 1;
    nextConversation = 1;
    nextAttachment = 1;
    conversations.clear();
    attachments.clear();
    tasksByText.clear();
  };

  const rowOf = (item: Conversation) => ({
    id: item.id,
    title: item.title,
    updated_date: item.updated,
    answering: typeof item.asking === "string",
    shared_with: sharing.audienceOf(item.id),
  });
  const shown = (item: Conversation) => ({
    ...rowOf(item),
    read_only: false,
    messages: [
      ...item.messages.filter((message) => message.kind !== "replaced"),
      ...(typeof item.asking === "string" && item.asking !== ""
        ? [{ id: 0, role: "user", kind: "asking", content: item.asking }]
        : []),
    ],
    summary: item.summary,
    runs: runs.ofConversation(item.id),
  });

  // Step 7: who else reads a conversation, and their own copy (without the votes, the files, the charts nor the cost)
  const sharing = createAiSharingMock({
    all: () => [...conversations.values()],
    find: (id) => conversations.get(id),
    row: rowOf,
    shown: (item) => {
      const read = shown(item);
      return {
        ...read,
        messages: read.messages.map((entry) => ({ ...entry, cards: [], feedback: null })),
      };
    },
    copy: (source, owner) => {
      const item: Conversation = {
        id: `conv-${String(nextConversation++)}`,
        owner,
        title: source.title,
        updated: new Date().toISOString(),
        messages: source.messages
          .filter((entry) => entry.kind === "message" || entry.kind === "stopped")
          .map((entry) => ({
            ...entry,
            id: nextId++,
            credits: 0,
            feedback: null,
            cards: [],
            run_id: null,
          })),
        summary: null,
      };
      conversations.set(item.id, item);
      return item;
    },
  });

  /** The messages the model still reads whole: the ones after the summary. */
  const pending = (item: Conversation) =>
    item.messages.filter(
      (message) =>
        message.kind !== "replaced" &&
        (item.summary === null || message.id > item.summary.until_message_id),
    );
  const contextOf = (item: Conversation | null) => {
    const perMessage = weight === "big" ? 900 : 150;
    const messages = item === null ? [] : pending(item);
    const summary = item === null || item.summary === null ? 0 : SUMMARY_TOKENS;
    const used = INSTRUCTIONS + summary + messages.length * perMessage;
    const left = messages.length - KEEP;
    return {
      conversation_id: item?.id ?? null,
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
      summary: item?.summary ?? null,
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
    extra: {
      citations?: Citation[];
      knowledge?: Kind[];
      tools?: ToolCall[];
      cards?: Card[];
      unconfirmed?: boolean;
      runId?: string;
    } = {},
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
    tools: extra.tools ?? [],
    cards: extra.cards ?? [],
    unconfirmed: extra.unconfirmed ?? false,
    run_id: extra.runId ?? null,
    task: role === "user" ? (tasksByText.get(content) ?? null) : null,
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
        ended: (count: number) => {
          // `start` is the first piece: the deltas written are the rest
          const written = pieces.slice(0, Math.max(0, count - 1)).join("");
          const kept = written === "" ? null : save(written, true);
          return sse("done", {
            conversation_id: conversationId,
            message_id: kept?.id ?? null,
            answer: written,
            finish_reason: "stopped",
            credits: kept?.credits ?? 0,
            usage: kept?.usage,
            citations: [],
            knowledge: kept?.knowledge ?? [],
            web_credits: 0,
          });
        },
      },
    };
  };

  /** The conversation answers [text] until [reply] ends, whoever is looking ("" for "Another answer"). */
  const answering = (item: Conversation, text: string, reply: Reply): Reply => {
    const stream = reply.stream;
    if (stream === undefined) return reply;
    item.asking = text;
    item.stop = false;
    const free = () => {
      item.asking = null;
      item.stop = false;
    };
    const { last, ended } = stream;
    return {
      ...reply,
      stream: {
        ...stream,
        last: () => {
          free();
          return last?.() ?? "";
        },
        stopped: () => item.stop === true && ended !== undefined,
        ended: (count: number) => {
          free();
          return ended?.(count) ?? "";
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
    // 3.1.27: its owner reads it and downloads it
    const opened = /^\/(\d+)\/(text|file)$/.exec(rest);
    const read = list.find((entry) => entry.id === Number(opened?.[1]));
    if (opened !== null && read !== undefined && method === "GET") {
      const text = `The text of ${read.source}.`;
      if (opened[2] === "file") return fileReply(read.source, text);
      return ok({
        id: read.id,
        source: read.source,
        title: read.title,
        kind: "text",
        text,
        cut: false,
        char_count: read.char_count,
        can_download: true,
      });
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
    (["sources", "general", "web", "app"] as const).filter((kind) => use[kind]);

  /** 5b: the live answer of a question that reads the app: what it looks up shows before the answer. */
  const readsTheApp = (conversation: Conversation, text: string, use: Use): Reply => {
    // Step 6: a question that asks for a chart answers with its query, and the page draws it
    const chart = /chart/i.test(text);
    const tool = { name: chart ? "report_query" : "organization_members", status: "ok" };
    const answer = chart ? "Two people joined in December." : "Your company has 3 members.";
    const cards = chart ? [{ kind: "report", data: { query: CHART_OF_CHAT } }] : [];
    return {
      status: 200,
      body: null,
      stream: {
        delayMs: 400,
        pieces: [
          sse("start", { conversation_id: conversation.id }),
          sse("tool", { name: tool.name, status: "running" }),
          sse("tool", tool),
          sse("delta", { text: answer }),
        ],
        last: () => {
          const stored = message("assistant", answer, "message", 4, {
            citations: [],
            knowledge: usedOf(use),
            tools: [tool],
            cards,
          });
          conversation.messages.push(message("user", text), stored);
          return sse("done", {
            conversation_id: conversation.id,
            message_id: stored.id,
            answer,
            cards,
            finish_reason: "stop",
            credits: 4,
            usage: stored.usage,
            citations: [],
            knowledge: stored.knowledge,
            web_credits: 0,
            tools: stored.tools,
            run: null,
          });
        },
      },
    };
  };

  /** 5b: the model says it did it and did not: the backend makes it write again, it insists, and the answer is marked. */
  const onlySaysIt = (conversation: Conversation, text: string, use: Use): Reply => {
    const answer = "I have invited them, as you asked.";
    return {
      status: 200,
      body: null,
      stream: {
        delayMs: 300,
        pieces: [
          sse("start", { conversation_id: conversation.id }),
          sse("delta", { text: "They have been invited." }),
          sse("restart", {}),
          sse("delta", { text: answer }),
        ],
        last: () => {
          const stored = message("assistant", answer, "message", 4, {
            citations: [],
            knowledge: usedOf(use),
            unconfirmed: true,
          });
          conversation.messages.push(message("user", text), stored);
          return sse("done", {
            conversation_id: conversation.id,
            message_id: stored.id,
            answer,
            finish_reason: "stop",
            credits: 4,
            usage: stored.usage,
            citations: [],
            knowledge: stored.knowledge,
            web_credits: 0,
            tools: [],
            run: null,
            unconfirmed: true,
          });
        },
      },
    };
  };

  /** 5b: a question that changes something: it stops before doing it and waits for the person in the conversation. */
  const changesTheApp = (
    conversation: Conversation,
    owner: string,
    text: string,
    use: Use,
  ): Reply => ({
    status: 200,
    body: null,
    stream: {
      delayMs: 200,
      pieces: [
        sse("start", { conversation_id: conversation.id }),
        sse("tool", { name: "organization_invite", status: "running" }),
        sse("tool", { name: "organization_invite", status: "awaiting_approval" }),
      ],
      last: () => {
        conversation.messages.push(message("user", text));
        const run = runs.startChat(owner, conversation.id, text, (answer, tool) => {
          conversation.messages.push(
            message("user", "Approve", "run_decision", 0, { runId: run.id }),
            message("assistant", answer, "message", 2, {
              citations: [],
              knowledge: usedOf(use),
              tools: [tool],
              runId: run.id,
            }),
          );
        });
        conversation.messages.push(
          message("assistant", "We stopped for your approval.", "run_pause", 0, { runId: run.id }),
        );
        return sse("done", {
          conversation_id: conversation.id,
          message_id: null,
          answer: "",
          finish_reason: "awaiting_approval",
          credits: 3,
          usage: { input_tokens: 120, output_tokens: 20, total_tokens: 140 },
          citations: [],
          knowledge: usedOf(use),
          web_credits: 0,
          tools: [],
          run,
        });
      },
    },
  });

  const titleOf = (text: string) => {
    const task = tasksByText.get(text);
    if (task === undefined) return text.slice(0, 80);
    const values = task.values.map((item) => item.value).join(", ");
    return values === "" ? task.title : `${task.title}: ${values}`;
  };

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
    const busy =
      item === undefined
        ? [...conversations.values()].find((one) => one.owner === owner && one.asking === text)
        : typeof item.asking === "string"
          ? item
          : undefined;
    if (busy !== undefined)
      return {
        status: 409,
        body: envelope(409, "Conflict", {
          reason: item === undefined ? "same_question" : "still_answering",
          conversation_id: busy.id,
        }),
      };
    if (item === undefined) {
      item = {
        id:
          typeof body.new_conversation_id === "string"
            ? body.new_conversation_id
            : `conv-${String(nextConversation++)}`,
        owner,
        title: titleOf(text),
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
    return answering(conversation, text, answerOf(conversation, owner, text, use));
  };

  /** The answer to [text] in [conversation], by what it says and what the question uses. */
  const answerOf = (conversation: Conversation, owner: string, text: string, use: Use): Reply => {
    const nothing = text.toLowerCase().includes("nothing");
    if (use.app && /only say it/i.test(text)) return onlySaysIt(conversation, text, use);
    if (use.app && EMAIL.test(text)) return changesTheApp(conversation, owner, text, use);
    if (use.app && /team|chart/i.test(text)) return readsTheApp(conversation, text, use);
    // Near the limit the older messages are summarized first, as the backend does
    const measured = contextOf(conversation);
    const perMessage = weight === "big" ? 900 : 150;
    const made =
      measured.used + perMessage * 2 > (ROOM * SUMMARY_AT) / 100 ? summarize(conversation) : null;
    // What the answer says and cites: the files ([1]), the model alone, and the web after the files
    const base = mode === "slow" ? SLOW : nothing ? NOT_IN_FILES : use.sources ? ANSWER : GENERAL;
    const file = /attached/i.test(text) ? attachments.get(conversation.id)?.[0] : undefined;
    const cited =
      nothing || !use.sources || mode === "slow"
        ? []
        : file === undefined
          ? CITATIONS
          : [citationOfFile(file)];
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
    const written = live(conversation.id, mode === "slow" ? SLOW : AGAIN, 2, (answer, stopped) => {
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
    return answering(conversation, "", written);
  };

  /** [use]: what a question of the chat or "Another answer" uses (4c). [isMember]: who works in the company entered. */
  const route = (
    call: Call,
    owner: string,
    use: Use,
    isMember: (email: string) => boolean = () => false,
  ): Reply | null => {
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
          share: sharing.piece(),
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
    if (method === "GET" && path === "/ai/context") return ok(contextOf(null));
    const shared = sharing.route(call, owner, isMember);
    if (shared !== null) return shared;
    const one =
      /^\/ai\/conversations\/([^/]+)(\/regenerate|\/stop|\/context|\/summarize|\/messages\/(\d+)\/feedback)?$/.exec(
        path,
      );
    if (one === null) return null;
    const item = conversations.get(one[1] ?? "");
    if (item === undefined || item.owner !== owner) return notFound;
    if (one[2] === "/regenerate" && method === "POST") return again(item, use);
    if (one[2] === "/stop" && method === "POST") {
      item.stop = typeof item.asking === "string";
      return ok({ id: item.id, stopped: item.stop });
    }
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
      sharing.forget(item.id);
      return ok(null);
    }
    return null;
  };

  /** `chat` of `/__ai`: `ok`, `cap` or `slow`; `context`: `small`, `big` or `full` (4b). */
  const control = (body: Record<string, unknown>) => {
    if (body.chat === "ok" || body.chat === "cap" || body.chat === "slow") mode = body.chat;
    if (body.context === "small" || body.context === "big" || body.context === "full")
      weight = body.context;
    // A person with many conversations: the list of the chat is longer than the screen
    if (typeof body.conversations === "number" && typeof body.owner === "string")
      for (let index = 1; index <= body.conversations; index++) {
        const id = `conv-${String(nextConversation++)}`;
        const updated = new Date(Date.now() - (body.conversations - index) * 60_000).toISOString();
        const title = `Conversation ${String(index)}`;
        const messages = [message("user", title), message("assistant", "Done.", "message", 1)];
        conversations.set(id, { id, owner: body.owner, title, updated, messages, summary: null });
      }
    return { chat: mode, context: weight, ...sharing.control(body) };
  };

  return { reset, route, control, keepTask, given: sharing.given };
}
