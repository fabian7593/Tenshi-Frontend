// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CREDITS_CHANGED } from "@/lib/credits-changed";
import { renderIntl } from "../../../../test/render";
import type { ChatMessage, ConversationView } from "../chat-rules";

const { actions, push } = vi.hoisted(() => ({
  actions: { reload: vi.fn(), rename: vi.fn(), remove: vi.fn(), feedback: vi.fn() },
  push: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, refresh: vi.fn() }),
  usePathname: () => "/ai/chat",
}));
vi.mock("../actions/chat", () => ({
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

const refusal = (status: number, view: unknown) => () =>
  Promise.resolve(Response.json({ view }, { status }));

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
  ...over,
});

const conversation = (over: Partial<ConversationView> = {}): ConversationView => ({
  id: "c-1",
  title: "Returns",
  updatedAt: new Date().toISOString(),
  readOnly: false,
  summary: null,
  messages: [
    message({ id: 1, content: "Which returns apply?" }),
    message({ id: 2, role: "assistant", content: "Within 7 days [1].", credits: 4 }),
  ],
  ...over,
});

const draw = (props: { conversation?: ConversationView | null; available?: number | null } = {}) =>
  renderIntl(
    <ChatScreen
      conversation={props.conversation === undefined ? null : props.conversation}
      rows={props.conversation ? [props.conversation] : []}
      tiers={["standard"]}
      available={props.available === undefined ? 50 : props.available}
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
      tier: "standard",
      use: {},
    });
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

  it("keeps what was written when the person stops it, and reads it back once it is saved", async () => {
    fetchMock.mockImplementation(
      liveAnswer(
        [
          ["start", { conversation_id: "c-1" }],
          ["delta", { text: "Within seven" }],
        ],
        true,
      ),
    );
    const saved = conversation().messages;
    actions.reload.mockResolvedValue({
      ok: true,
      available: 45,
      conversation: conversation({
        messages: [
          ...saved,
          message({ id: 3, content: "And for restaurants?" }),
          message({
            id: 4,
            role: "assistant",
            kind: "stopped",
            content: "Within seven",
            credits: 1,
          }),
        ],
      }),
    });
    draw({ conversation: conversation() });
    ask("And for restaurants?");
    await waitFor(() => {
      expect(screen.getByTestId("chat-live")).toHaveTextContent("Within seven");
    });
    fireEvent.click(screen.getByTestId("chat-stop"));
    expect(await screen.findByTestId("chat-stopped")).toHaveTextContent("Stopped");
    await waitFor(() => {
      expect(screen.getByTestId("chat-available")).toHaveTextContent("45 credits left");
    });
    expect(actions.reload).toHaveBeenCalledWith("c-1");
    expect(screen.getAllByTestId("chat-cost").at(-1)).toHaveTextContent("1 credit");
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

  it("only reads a conversation shared with the person", () => {
    draw({ conversation: conversation({ readOnly: true }) });
    expect(screen.queryByTestId("chat-input")).toBeNull();
    expect(screen.queryByTestId("chat-again")).toBeNull();
    expect(screen.queryByTestId("chat-useful")).toBeNull();
    expect(screen.getByText(/shared with you/)).toBeInTheDocument();
  });
});
