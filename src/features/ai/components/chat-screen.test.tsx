// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CREDITS_CHANGED } from "@/lib/credits-changed";
import { renderIntl } from "../../../../test/render";
import type { ChatMessage, ChatContext, ConversationView } from "../chat-rules";

const { actions, push, path } = vi.hoisted(() => ({
  actions: {
    reload: vi.fn(),
    rename: vi.fn(),
    remove: vi.fn(),
    feedback: vi.fn(),
    stop: vi.fn(),
    list: vi.fn(),
  },
  path: { now: "/ai/chat" },
  push: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => path.now,
}));
vi.mock("../actions/chat", () => ({
  conversationsAction: actions.list,
  stopAnswerAction: actions.stop,
  reloadConversationAction: actions.reload,
  renameConversationAction: actions.rename,
  deleteConversationAction: actions.remove,
  feedbackAction: actions.feedback,
}));

vi.mock("../actions/context", () => ({
  contextAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
  summarizeAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
}));

import { ChatScreen } from "./chat-screen";

const encoder = new TextEncoder();
const piece = (event: string, data: unknown) =>
  encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

/** A live answer as the route of the web passes it on; with [hold] it stays open until the request is aborted. */
function liveAnswer(events: [string, unknown][], hold = false) {
  return (_url: string, init?: RequestInit) => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const [event, data] of events) controller.enqueue(piece(event, data));
        if (!hold) controller.close();
        init?.signal?.addEventListener("abort", () => {
          controller.error(new DOMException("The user aborted a request.", "AbortError"));
        });
      },
    });
    return Promise.resolve(
      new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8" } }),
    );
  };
}

const refusal = (status: number, view: unknown, conversationId?: string) => () =>
  Promise.resolve(Response.json({ view, conversationId }, { status }));

/** An answer that stays open until [end] writes its last events (or [cut] breaks it). */
function openAnswer(events: [string, unknown][]) {
  const held: { controller: ReadableStreamDefaultController<Uint8Array> | null } = {
    controller: null,
  };
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      held.controller = controller;
      for (const [event, data] of events) controller.enqueue(piece(event, data));
    },
  });
  return {
    respond: () =>
      Promise.resolve(new Response(body, { headers: { "content-type": "text/event-stream" } })),
    end: (last: [string, unknown][]) => {
      for (const [event, data] of last) held.controller?.enqueue(piece(event, data));
      held.controller?.close();
    },
    cut: () => {
      held.controller?.error(new Error("the connection was lost"));
    },
  };
}

const sentBody = () => {
  const [, init] = fetchMock.mock.calls.at(-1) as [string, RequestInit];
  return JSON.parse(String(init.body)) as Record<string, unknown>;
};

const message = (over: Partial<ChatMessage>): ChatMessage => ({
  id: 1,
  role: "user",
  kind: "message",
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
  ...over,
});

const conversation = (over: Partial<ConversationView> = {}): ConversationView => ({
  id: "c-1",
  title: "Returns",
  updatedAt: new Date().toISOString(),
  answering: false,
  readOnly: false,
  summary: null,
  messages: [
    message({ id: 1, content: "Which returns apply?" }),
    message({ id: 2, role: "assistant", content: "Within 7 days [1].", credits: 4 }),
  ],
  ...over,
});

const draw = (
  props: {
    conversation?: ConversationView | null;
    available?: number | null;
    total?: number;
    context?: ChatContext;
  } = {},
) =>
  renderIntl(
    <ChatScreen
      conversation={props.conversation === undefined ? null : props.conversation}
      rows={props.conversation ? [props.conversation] : []}
      tiers={["standard"]}
      available={props.available === undefined ? 50 : props.available}
      total={props.total ?? null}
      context={props.context ?? null}
      feedback={{ reasons: ["incorrect", "other"], maxComment: 1000 }}
      rights={{ rename: true, remove: true }}
    />,
  );

const ask = (text: string) => {
  fireEvent.change(screen.getByTestId("chat-input"), { target: { value: text } });
  fireEvent.click(screen.getByTestId("chat-send"));
};

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, "", "/ai/chat");
});
afterEach(() => {
  path.now = "/ai/chat";
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("the chat", () => {
  it("writes the answer as it comes, says what it cost and takes the address of the new conversation", async () => {
    fetchMock.mockImplementation(
      liveAnswer([
        ["start", { conversation_id: "c-9" }],
        ["delta", { text: "Fresh bread " }],
        ["delta", { text: "has no returns." }],
        [
          "done",
          {
            conversation_id: "c-9",
            message_id: 12,
            answer: "Fresh bread has no returns.",
            finish_reason: "stop",
            credits: 3,
            usage: { input_tokens: 412, output_tokens: 38, total_tokens: 450 },
            citations: [],
          },
        ],
      ]),
    );
    const changed = vi.fn();
    window.addEventListener(CREDITS_CHANGED, changed);
    draw();
    expect(screen.getByText("Ask the AI")).toBeInTheDocument();
    ask("Can fresh bread be returned?");
    const answer = await screen.findByTestId("chat-answer");
    expect(answer).toHaveTextContent("Fresh bread has no returns.");
    expect(screen.getByTestId("chat-cost")).toHaveTextContent("3 credits");
    expect(screen.getByTestId("chat-available")).toHaveTextContent("47 credits left");
    // The chip of the top bar reads the credits again once the answer is charged
    expect(changed).toHaveBeenCalledTimes(1);
    window.removeEventListener(CREDITS_CHANGED, changed);
    expect(window.location.pathname).toBe("/ai/chat/c-9");
    expect(screen.getByTestId("chat-row")).toHaveTextContent("Can fresh bread be returned?");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/ai/chat/stream");
    expect(JSON.parse(String(init.body))).toEqual({
      regenerate: false,
      message: "Can fresh bread be returned?",
      conversationId: null,
      newConversationId: expect.any(String) as string,
      tier: "standard",
      use: {},
    });
  });

  it("takes the address of the new conversation also when the code answers at once, without a beginning", async () => {
    fetchMock.mockImplementation(
      liveAnswer([
        [
          "done",
          {
            conversation_id: "c-10",
            message_id: 13,
            answer: "Done, I will remember it: short answers.",
            finish_reason: "stop",
            credits: 0,
            usage: { input_tokens: 0, output_tokens: 0, total_tokens: 0 },
            citations: [],
          },
        ],
      ]),
    );
    draw();
    ask("Remember that I like short answers");
    expect(await screen.findByTestId("chat-answer")).toHaveTextContent("I will remember it");
    // A reload shows the same conversation, not an empty one
    expect(window.location.pathname).toBe("/ai/chat/c-10");
  });

  it("gives the question back when a cap or the credits refuse it, and leaves the reason to the sheet", async () => {
    fetchMock.mockImplementation(
      refusal(402, { kind: "refused", reason: "credit_cap", facts: { limit: 100, used: 100 } }),
    );
    draw();
    ask("One more question");
    await waitFor(() => {
      expect(screen.getByTestId("chat-input")).toHaveValue("One more question");
    });
    expect(screen.queryByTestId("chat-question")).toBeNull();
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("says why when it is refused for another reason", async () => {
    fetchMock.mockImplementation(refusal(429, { kind: "tooMany" }));
    draw();
    ask("Again and again");
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("chat-input")).toHaveValue("Again and again");
  });

  it('"Stop" asks the backend to end the answer, and keeps what was written with what it cost', async () => {
    const answer = openAnswer([
      ["start", { conversation_id: "c-1" }],
      ["delta", { text: "Within seven" }],
    ]);
    fetchMock.mockImplementation(answer.respond);
    actions.stop.mockResolvedValue({ ok: true, stopped: true });
    draw({ conversation: conversation() });
    ask("And for restaurants?");
    await waitFor(() => {
      expect(screen.getByTestId("chat-live")).toHaveTextContent("Within seven");
    });
    fireEvent.click(screen.getByTestId("chat-stop"));
    expect(actions.stop).toHaveBeenCalledWith("c-1");
    await waitFor(() => {
      expect(screen.getByTestId("chat-stop")).toBeDisabled();
    });
    answer.end([
      [
        "done",
        {
          conversation_id: "c-1",
          message_id: 9,
          answer: "Within seven",
          finish_reason: "stopped",
          credits: 1,
          citations: [],
        },
      ],
    ]);
    expect(await screen.findByTestId("chat-stopped")).toHaveTextContent("Stopped");
    expect(screen.getByTestId("chat-available")).toHaveTextContent("49 credits left");
    expect(screen.getAllByTestId("chat-cost").at(-1)).toHaveTextContent("1 credit");
    expect(actions.reload).not.toHaveBeenCalled();
  });

  it('"Stop" before a word gives the question back, and the conversation leaves the list', async () => {
    const answer = openAnswer([]);
    fetchMock.mockImplementation(answer.respond);
    actions.stop.mockResolvedValue({ ok: true, stopped: true });
    draw();
    ask("Too fast");
    fireEvent.click(await screen.findByTestId("chat-stop"));
    expect(actions.stop).toHaveBeenCalledWith(sentBody().newConversationId);
    answer.end([
      ["done", { conversation_id: null, message_id: null, answer: "", finish_reason: "stopped" }],
    ]);
    await waitFor(() => {
      expect(screen.getByTestId("chat-input")).toHaveValue("Too fast");
    });
    expect(screen.queryByTestId("chat-row")).toBeNull();
    expect(screen.getByText("Ask the AI")).toBeInTheDocument();
  });

  it("asks the last question again and puts the new answer in place of the old one", async () => {
    fetchMock.mockImplementation(
      liveAnswer([
        ["start", { conversation_id: "c-1" }],
        ["delta", { text: "Seven days." }],
        [
          "done",
          {
            conversation_id: "c-1",
            message_id: 5,
            answer: "Seven days.",
            finish_reason: "stop",
            credits: 2,
            citations: [],
          },
        ],
      ]),
    );
    draw({ conversation: conversation() });
    expect(screen.getAllByTestId("chat-again")).toHaveLength(1);
    fireEvent.click(screen.getByTestId("chat-again"));
    await waitFor(() => {
      expect(screen.getByTestId("chat-answer")).toHaveTextContent("Seven days.");
    });
    expect(screen.getAllByTestId("chat-answer")).toHaveLength(1);
    expect(screen.getByTestId("chat-available")).toHaveTextContent("48 credits left");
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/ai/chat/stream");
    expect(JSON.parse(String(init.body))).toEqual({
      regenerate: true,
      conversationId: "c-1",
      tier: "standard",
      use: {},
    });
  });

  it("says why an answer cost what it cost: what the model read and wrote", async () => {
    draw({
      conversation: conversation({
        messages: [
          message({ id: 1, content: "Which returns apply?" }),
          message({
            id: 2,
            role: "assistant",
            content: "Within 7 days.",
            credits: 2,
            tokens: { input: 412, output: 38 },
          }),
          message({ id: 3, content: "And for cakes?" }),
          message({ id: 4, role: "assistant", content: "The same.", credits: 1 }),
        ],
      }),
    });
    // Only an answer that knows its tokens explains them
    expect(screen.getAllByRole("button", { name: "Why it cost this" })).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Why it cost this" }));
    const note = await screen.findByTestId("chat-cost-why");
    expect(note).toHaveTextContent("It read 412 tokens");
    expect(note).toHaveTextContent("and wrote 38");
    expect(within(note).getByRole("link", { name: "How the AI charges" })).toHaveAttribute(
      "href",
      "/credits#ai-cost",
    );
  });

  it("shows the citations of an answer and the sources it used", () => {
    draw({
      conversation: conversation({
        messages: [
          message({ id: 1, content: "Which returns apply?" }),
          message({
            id: 2,
            role: "assistant",
            content: "Within **7 days** [1].",
            citations: [
              {
                n: 1,
                title: "Returns policy",
                source: null,
                excerpt: "Sealed products: 7 days.",
                fromAgency: false,
                attachment: false,
                web: false,
                url: null,
              },
            ],
          }),
        ],
      }),
    });
    const answer = screen.getByTestId("chat-answer");
    expect(within(answer).getByTestId("chat-cite")).toHaveTextContent("1");
    expect(within(answer).getByText("7 days").tagName).toBe("STRONG");
    expect(answer).toHaveTextContent("[1] Returns policy");
  });

  it("an answer without a word says so, and is not called an answer that is not in the files", () => {
    draw({
      conversation: conversation({
        messages: [
          message({ id: 1, content: "Make a chart" }),
          message({ id: 2, role: "assistant", content: "  ", knowledge: ["sources", "general"] }),
        ],
      }),
    });
    expect(screen.getByTestId("chat-empty-answer")).toHaveTextContent(/wrote nothing/);
    expect(screen.queryByText(/Not in your files/)).toBeNull();
  });

  it("says under the box that the AI can make mistakes (3.2.4), like ChatGPT and Claude", () => {
    draw();
    expect(screen.getByTestId("chat-may-be-wrong")).toHaveTextContent(
      "The AI can make mistakes. Check important information.",
    );
  });

  it("only reads a conversation shared with the person", () => {
    draw({ conversation: conversation({ readOnly: true }) });
    expect(screen.queryByTestId("chat-input")).toBeNull();
    expect(screen.queryByTestId("chat-may-be-wrong")).toBeNull();
    expect(screen.queryByTestId("chat-again")).toBeNull();
    expect(screen.queryByTestId("chat-useful")).toBeNull();
    expect(screen.getByTestId("chat-read-only")).toHaveTextContent(
      /You can read this conversation/,
    );
  });
});

describe("the chat is not lost when the person leaves (3.1.27)", () => {
  const done = (id: string, answer: string): [string, unknown] => [
    "done",
    { conversation_id: id, message_id: 7, answer, finish_reason: "stop", credits: 2 },
  ];
  const kept = (over: Partial<ConversationView> = {}) => ({
    ok: true,
    available: 44,
    conversation: conversation(over),
  });

  it("a new conversation is in the list from the moment its question is sent, with the id the screen made", async () => {
    const answer = openAnswer([]);
    fetchMock.mockImplementation(answer.respond);
    draw();
    ask("Which returns apply?");
    const row = await screen.findByTestId("chat-row");
    expect(row).toHaveTextContent("Which returns apply?");
    expect(within(row).getByTestId("chat-row-answering")).toHaveTextContent("Answering");
    const id = String(sentBody().newConversationId);
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(row).toHaveAttribute("href", `/ai/chat/${id}`);
    answer.end([["start", { conversation_id: id }], done(id, "Seven days.")]);
    expect(await screen.findByTestId("chat-answer")).toHaveTextContent("Seven days.");
    expect(window.location.pathname).toBe(`/ai/chat/${id}`);
    expect(screen.queryByTestId("chat-row-answering")).toBeNull();
    // It answers for itself: nothing was read again
    expect(actions.list).not.toHaveBeenCalled();
  });

  it("a conversation that is answering when it opens is followed until its answer is there, and may be stopped", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const asking = message({ id: 3, kind: "asking", content: "And for cakes?" });
    actions.reload
      .mockResolvedValueOnce(kept({ answering: true, messages: [asking] }))
      .mockResolvedValue(
        kept({
          messages: [
            message({ id: 3, content: "And for cakes?" }),
            message({ id: 4, role: "assistant", content: "The same days.", credits: 2 }),
          ],
        }),
      );
    actions.stop.mockResolvedValue({ ok: true, stopped: true });
    draw({ conversation: conversation({ answering: true, messages: [asking] }) });
    expect(screen.getByTestId("chat-live")).toHaveTextContent("Thinking");
    expect(screen.getByTestId("chat-question")).toHaveTextContent("And for cakes?");
    fireEvent.click(screen.getByTestId("chat-stop"));
    expect(actions.stop).toHaveBeenCalledWith("c-1");
    await vi.advanceTimersByTimeAsync(2000);
    expect(await screen.findByTestId("chat-answer")).toHaveTextContent("The same days.");
    expect(screen.queryByTestId("chat-live")).toBeNull();
    expect(screen.getByTestId("chat-available")).toHaveTextContent("44 credits left");
    expect(fetchMock).not.toHaveBeenCalled();
    vi.useRealTimers();
  });

  it("the same question is not asked twice: the conversation that answers it opens", async () => {
    fetchMock.mockImplementation(
      refusal(409, { kind: "refused", reason: "same_question" }, "c-77"),
    );
    draw();
    ask("Which returns apply?");
    await waitFor(() => {
      expect(push).toHaveBeenCalledWith("/ai/chat/c-77");
    });
    expect(screen.getByTestId("chat-input")).toHaveValue("Which returns apply?");
  });

  it("an answer whose connection broke is read from the backend, and a question nobody kept goes back to the box", async () => {
    const answer = openAnswer([
      ["start", { conversation_id: "c-1" }],
      ["delta", { text: "The sa" }],
    ]);
    fetchMock.mockImplementation(answer.respond);
    actions.reload.mockResolvedValueOnce(
      kept({
        messages: [
          message({ id: 5, content: "And for cakes?" }),
          message({ id: 6, role: "assistant", content: "The same days.", credits: 2 }),
        ],
      }),
    );
    draw({ conversation: conversation() });
    ask("And for cakes?");
    await waitFor(() => {
      expect(screen.getByTestId("chat-live")).toHaveTextContent("The sa");
    });
    answer.cut();
    expect(await screen.findByText("The same days.")).toBeInTheDocument();
    expect(screen.getByTestId("chat-input")).toHaveValue("");

    const lost = openAnswer([["start", { conversation_id: "c-1" }]]);
    fetchMock.mockImplementation(lost.respond);
    actions.reload.mockResolvedValueOnce(kept());
    ask("Is it open?");
    await screen.findByTestId("chat-live");
    lost.end([["error", {}]]);
    await waitFor(() => {
      expect(screen.getByTestId("chat-input")).toHaveValue("Is it open?");
    });
  });

  it("a question left without an answer may be asked again, with the reason when there is one", async () => {
    const note = message({
      id: 4,
      role: "assistant",
      kind: "note",
      content: "The AI credits ran out.",
    });
    const { unmount } = draw({
      conversation: conversation({
        messages: [message({ id: 3, content: "And for cakes?" }), note],
      }),
    });
    expect(screen.getByTestId("chat-unanswered")).toHaveTextContent("The AI credits ran out.");
    expect(screen.queryByTestId("chat-again")).toBeNull();
    unmount();

    draw({
      conversation: conversation({
        messages: [message({ id: 3, kind: "asking", content: "And for cakes?" })],
      }),
    });
    expect(screen.getByTestId("chat-unanswered")).toHaveTextContent("left without an answer");
    const answer = openAnswer([]);
    fetchMock.mockImplementation(answer.respond);
    fireEvent.click(screen.getByTestId("chat-ask-again"));
    await screen.findByTestId("chat-live");
    expect(sentBody()).toEqual(
      expect.objectContaining({ message: "And for cakes?", conversationId: "c-1" }),
    );
  });

  it("a new chat already says how much is left: the credits with their percent, and the memory of the chat", () => {
    draw({
      available: 45,
      total: 50,
      context: {
        window: 8192,
        reserved: 1024,
        room: 7168,
        used: 184,
        percent: 3,
        parts: { instructions: 160, summary: 0, messages: 0 },
        summarizable: 0,
        summaryAt: 80,
        autoSummary: true,
        summaryCredits: 0,
      },
    });
    expect(screen.getByTestId("chat-available")).toHaveTextContent(
      "You have 45 credits left (90%)",
    );
    expect(screen.getByTestId("chat-available")).toHaveAttribute("href", "/credits");
    expect(screen.getByTestId("chat-context-meter")).toHaveTextContent("Space used 3%");
  });

  it('"New conversation" before the answer begins starts empty too, and tells the backend that nobody reads it', async () => {
    let signal: AbortSignal | null | undefined;
    const answer = openAnswer([]);
    fetchMock.mockImplementation((_url: string, init?: RequestInit) => {
      signal = init?.signal;
      return answer.respond();
    });
    draw();
    ask("Cakes");
    await screen.findByTestId("chat-live");
    const link = screen.getByTestId("chat-new");
    link.addEventListener("click", (event) => {
      event.preventDefault();
    });
    fireEvent.click(link);
    expect(screen.queryByTestId("chat-live")).toBeNull();
    expect(screen.getByText("Ask the AI")).toBeInTheDocument();
    expect(screen.getByTestId("chat-row-answering")).toBeInTheDocument();
    expect(signal?.aborted).toBe(true);
    expect(actions.stop).not.toHaveBeenCalled();
  });

  it('"New conversation" starts empty and leaves the one before in the list, until its answer is there', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const answer = openAnswer([]);
    fetchMock.mockImplementation(answer.respond);
    const row = { id: "c-5", title: "Cakes", updatedAt: new Date().toISOString() };
    const screenOf = (rows: ConversationView[] | (typeof row & { answering: boolean })[]) => (
      <ChatScreen
        conversation={null}
        rows={rows}
        tiers={["standard"]}
        available={50}
        feedback={null}
        rights={{ rename: true, remove: true }}
      />
    );
    // The list as it was before the question: the page may bring it again when the person comes back to it
    const before: ConversationView[] = [];
    const { rerender } = renderIntl(screenOf(before));
    ask("Cakes");
    await screen.findByTestId("chat-live");
    row.id = String(sentBody().newConversationId);
    path.now = `/ai/chat/${row.id}`;
    rerender(screenOf(before));
    expect(screen.getByTestId("chat-live")).toBeInTheDocument();

    path.now = "/ai/chat";
    rerender(screenOf(before));
    expect(screen.queryByTestId("chat-live")).toBeNull();
    expect(screen.getByText("Ask the AI")).toBeInTheDocument();
    expect(screen.getByTestId("chat-row-answering")).toBeInTheDocument();
    rerender(screenOf([{ ...row, answering: true }]));
    expect(screen.getAllByTestId("chat-row-answering")).toHaveLength(1);
    actions.list.mockResolvedValue({ ok: true, rows: [{ ...row, answering: false }] });
    await vi.advanceTimersByTimeAsync(3500);
    await waitFor(() => {
      expect(screen.queryByTestId("chat-row-answering")).toBeNull();
    });
    expect(screen.getByTestId("chat-row")).toHaveTextContent("Cakes");
    vi.useRealTimers();
  });
});
