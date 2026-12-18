import { describe, expect, it } from "vitest";
import { blocksOf, inlineOf } from "./answer-blocks";
import { byDay } from "./by-day";
import {
  cardsOf,
  contextNear,
  contextTone,
  summaryIndex,
  lastAnswerIndex,
  readSse,
  titleOf,
  withCitations,
  revealStep,
  tokensOf,
  REVEAL_CATCH_UP_FRAMES,
  REVEAL_MIN_CHARS,
  type ChatMessage,
} from "./chat-rules";

const message = (role: ChatMessage["role"], content = "x"): ChatMessage => ({
  id: 1,
  role,
  kind: "message",
  content,
  credits: 0,
  tokens: null,
  citations: [],
  feedback: null,
  knowledge: [],
  webCredits: 0,
  rulesCredits: 0,
  outOfBounds: null,
  tools: [],
  cards: [],
  unconfirmed: false,
  runId: null,
  run: null,
  task: null,
});

describe("the live answer (Server-Sent Events)", () => {
  it("reads whole events and keeps a cut one for the next piece", () => {
    const first = readSse(
      'event: start\ndata: {"conversation_id":"c-1"}\n\nevent: delta\ndata: {"te',
    );
    expect(first.events).toEqual([{ event: "start", data: '{"conversation_id":"c-1"}' }]);
    const second = readSse(`${first.rest}xt":"Hi"}\n\nevent: done\r\ndata: {}\r\n\r\n`);
    expect(second.events).toEqual([
      { event: "delta", data: '{"text":"Hi"}' },
      { event: "done", data: "{}" },
    ]);
    expect(second.rest).toBe("");
  });

  it("ignores comments and events without data, and joins data of several lines", () => {
    expect(readSse(": ping\n\nevent: x\n\ndata: a\ndata: b\n\n").events).toEqual([
      { event: "message", data: "a\nb" },
    ]);
  });
});

describe("the list of conversations", () => {
  it("puts the ones used today first and the ones of before after, each as it came", () => {
    const now = new Date(2026, 11, 13, 15, 0);
    const rows = [
      {
        id: "a",
        title: "A",
        updatedAt: new Date(2026, 11, 13, 9, 0).toISOString(),
        answering: false,
      },
      {
        id: "b",
        title: "B",
        updatedAt: new Date(2026, 11, 12, 23, 59).toISOString(),
        answering: false,
      },
      { id: "c", title: "C", updatedAt: "not a date", answering: false },
    ];
    const { today, earlier } = byDay(rows, now);
    expect(today.map((row) => row.id)).toEqual(["a"]);
    expect(earlier.map((row) => row.id)).toEqual(["b", "c"]);
  });

  it("titles a new conversation with the beginning of its question", () => {
    expect(titleOf("  How do\n we  return? ")).toBe("How do we return?");
    expect(titleOf("x".repeat(250))).toHaveLength(200);
  });
});

describe("an answer", () => {
  it("shows as citations only the sources it really has", () => {
    expect(withCitations("Seven days [1]. Fresh food [2], not [7].", [1, 2])).toEqual([
      { text: "Seven days " },
      { cite: 1 },
      { text: ". Fresh food " },
      { cite: 2 },
      { text: ", not [7]." },
    ]);
    expect(withCitations("No sources [1].", [])).toEqual([{ text: "No sources [1]." }]);
  });

  it("leaves out the markers that point to no source, when it read numbered sources", () => {
    expect(withCitations("Not in the files [1-4]. Bake at 230 °C [5].", [], true)).toEqual([
      { text: "Not in the files" },
      { text: ". Bake at 230 °C" },
      { text: "." },
    ]);
    expect(withCitations("Seven days [1], see [1, 3] and a[7].", [1], true)).toEqual([
      { text: "Seven days " },
      { cite: 1 },
      { text: ", see" },
      { text: " and a[7]." },
    ]);
  });

  it("may be asked again only when it is the last message and follows a question", () => {
    expect(lastAnswerIndex([message("user"), message("assistant")])).toBe(1);
    expect(lastAnswerIndex([message("user")])).toBeNull();
    expect(lastAnswerIndex([message("assistant")])).toBeNull();
    expect(lastAnswerIndex([])).toBeNull();
  });
});

describe("the Markdown of an answer", () => {
  it("reads paragraphs, headings, lists and code into blocks, never HTML", () => {
    const text =
      "# Returns\nWithin **7 days**.\nUnopened only.\n\n- one\n- two\n1. first\n2) second\n```\n<b>x</b>\n```";
    expect(blocksOf(text)).toEqual([
      { kind: "heading", text: "Returns" },
      { kind: "paragraph", lines: ["Within **7 days**.", "Unopened only."] },
      { kind: "list", ordered: false, items: ["one", "two"] },
      { kind: "list", ordered: true, items: ["first", "second"] },
      { kind: "code", text: "<b>x</b>" },
    ]);
  });

  it("a numbered list after a list of points goes on from its own number, as in Markdown", () => {
    expect(
      blocksOf("1. **Agreements:**\n- open at 7\n2. **Tasks:**\n- Ana sends the quote"),
    ).toEqual([
      { kind: "list", ordered: true, items: ["**Agreements:**"] },
      { kind: "list", ordered: false, items: ["open at 7"] },
      { kind: "list", ordered: true, items: ["**Tasks:**"], start: 2 },
      { kind: "list", ordered: false, items: ["Ana sends the quote"] },
    ]);
  });

  it("an open fence (the answer is still coming) is code up to the end", () => {
    expect(blocksOf("Look:\n```js\nconst a = 1;")).toEqual([
      { kind: "paragraph", lines: ["Look:"] },
      { kind: "code", text: "const a = 1;" },
    ]);
  });

  it("reads bold and code inside a line", () => {
    expect(inlineOf("Use **npm** and `ci` now")).toEqual([
      { text: "Use " },
      { bold: "npm" },
      { text: " and " },
      { code: "ci" },
      { text: " now" },
    ]);
    expect(inlineOf("plain")).toEqual([{ text: "plain" }]);
  });
});

describe("the even pace of a live answer", () => {
  it("moves at least a little each frame and stops at the end of a word", () => {
    const text = "Bread needs flour, water and time.";
    const next = revealStep(0, text);
    expect(next).toBeGreaterThanOrEqual(REVEAL_MIN_CHARS);
    expect(text.slice(0, next)).toBe("Bread");
  });

  it("catches up with a long piece within a third of a second", () => {
    const text = "word ".repeat(200);
    let shown = 0;
    for (let frame = 0; frame < REVEAL_CATCH_UP_FRAMES * 4; frame++)
      shown = revealStep(shown, text);
    expect(shown).toBe(text.length);
    // The first frame of a long piece already moves a twentieth of it, not two letters
    expect(revealStep(0, text)).toBeGreaterThanOrEqual(text.length / REVEAL_CATCH_UP_FRAMES);
  });

  it("never goes past what came, nor back", () => {
    expect(revealStep(5, "Hello")).toBe(5);
    expect(revealStep(9, "Hello")).toBe(5);
  });

  it("cuts a word only when no space is near", () => {
    const text = "a".repeat(40);
    expect(revealStep(0, text)).toBe(REVEAL_MIN_CHARS);
  });
});

describe("the tokens of an answer", () => {
  it("reads what the model read and wrote, and nothing when there is none", () => {
    expect(tokensOf({ input_tokens: 412, output_tokens: 38 })).toEqual({ input: 412, output: 38 });
    expect(tokensOf({ input_tokens: 0, output_tokens: 0 })).toBeNull();
    expect(tokensOf(null)).toBeNull();
    expect(tokensOf({ input_tokens: -3, output_tokens: "9" })).toBeNull();
  });
});

describe("the context of a conversation (4b)", () => {
  const base = {
    window: 8192,
    reserved: 1024,
    room: 7168,
    used: 0,
    percent: 0,
    parts: { instructions: 0, summary: 0, messages: 0 },
    summarizable: 2,
    summaryAt: 80,
    autoSummary: true,
    summaryCredits: 2,
  };
  const message = (id: number | null) => ({
    id,
    role: "user" as const,
    kind: "message" as const,
    content: "",
    credits: 0,
    tokens: null,
    citations: [],
    feedback: null,
    knowledge: [],
    webCredits: 0,
    rulesCredits: 0,
    outOfBounds: null,
    tools: [],
    cards: [],
    unconfirmed: false,
    runId: null,
    run: null,
    task: null,
  });

  it("is near 10 points before the summary, and only with something to summarize", () => {
    expect(contextNear({ ...base, percent: 69 })).toBe(false);
    expect(contextNear({ ...base, percent: 70 })).toBe(true);
    expect(contextNear({ ...base, percent: 95, summarizable: 0 })).toBe(false);
  });

  it("goes from calm to warning to danger", () => {
    expect(contextTone({ ...base, percent: 40 })).toBe("accent");
    expect(contextTone({ ...base, percent: 75 })).toBe("warning");
    expect(contextTone({ ...base, percent: 99 })).toBe("warning");
    expect(contextTone({ ...base, percent: 100 })).toBe("danger");
    // Without the summary by itself, past the point it is already full for the next question
    expect(contextTone({ ...base, percent: 80, autoSummary: false })).toBe("danger");
  });

  it("puts the line after the last message the summary covers", () => {
    const summary = { text: "s", untilMessageId: 4, credits: 2 };
    const list = [message(1), message(2), message(4), message(6), message(null)];
    expect(summaryIndex(list, null)).toBeNull();
    expect(summaryIndex(list, summary)).toBe(2);
    expect(summaryIndex(list, { ...summary, untilMessageId: 0 })).toBe(-1);
  });
});

describe("the cards of an answer (step 6)", () => {
  it("keeps the charts and leaves out what this version does not know", () => {
    const card = { kind: "report", data: { query: { dataset: "members" } } };
    expect(cardsOf([card, { kind: "hologram", data: {} }, { kind: "report" }, null, 3])).toEqual([
      { kind: "report", query: { dataset: "members" } },
    ]);
    expect(cardsOf(undefined)).toEqual([]);
    expect(cardsOf("x")).toEqual([]);
  });
});
