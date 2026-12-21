// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ChatContext, ChatMessage, ConversationView } from "../chat-rules";

const { actions } = vi.hoisted(() => ({
  actions: { reload: vi.fn(), context: vi.fn(), summarize: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/ai/chat",
}));
vi.mock("../actions/chat", () => ({
  conversationsAction: vi.fn(() => Promise.resolve({ ok: false })),
  stopAnswerAction: vi.fn(() => Promise.resolve({ ok: true, stopped: true })),
  reloadConversationAction: actions.reload,
  renameConversationAction: vi.fn(),
  deleteConversationAction: vi.fn(),
  feedbackAction: vi.fn(),
}));
vi.mock("../actions/context", () => ({
  contextAction: actions.context,
  summarizeAction: actions.summarize,
}));

import { ChatScreen } from "./chat-screen";
import { ContextMeter, ContextNote, SummaryDivider } from "./context-meter";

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

const context = (over: Partial<ChatContext> = {}): ChatContext => ({
  window: 8192,
  reserved: 1024,
  room: 7168,
  used: 1920,
  percent: 27,
  parts: { instructions: 120, summary: 0, messages: 1800 },
  summarizable: 0,
  summaryAt: 80,
  autoSummary: true,
  summaryCredits: 2,
  ...over,
});

const NEAR = context({
  used: 5520,
  percent: 77,
  parts: { instructions: 120, summary: 0, messages: 5400 },
  summarizable: 2,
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
    message({ id: 2, role: "assistant", content: "Within 7 days." }),
    message({ id: 3, content: "And bread?" }),
    message({ id: 4, role: "assistant", content: "Bread has no returns." }),
    message({ id: 5, content: "And cakes?" }),
    message({ id: 6, role: "assistant", content: "Cakes have 1 day." }),
  ],
  ...over,
});

const SUMMARY = {
  text: "The person asked about returns: 7 days with the receipt.",
  untilMessageId: 2,
  credits: 2,
};

const draw = (props: { conversation: ConversationView; context: ChatContext | null }) =>
  renderIntl(
    <ChatScreen
      conversation={props.conversation}
      rows={[props.conversation]}
      tiers={["standard"]}
      available={50}
      feedback={null}
      rights={{ rename: true, remove: true }}
      context={props.context}
    />,
  );

beforeEach(() => {
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, "", "/ai/chat/c-1");
});
afterEach(() => {
  vi.clearAllMocks();
});

describe("the meter of the context", () => {
  it("says how full the conversation is and what fills it, without a summary to make yet", () => {
    renderIntl(
      <ContextMeter context={context()} working={false} nothing={false} onSummarize={vi.fn()} />,
    );
    const meter = screen.getByTestId("chat-context-meter");
    expect(meter).toHaveTextContent("27%");
    expect(meter).toHaveAccessibleName("Space used 27%: how full this conversation is");
    fireEvent.click(meter);
    const detail = screen.getByTestId("chat-context-detail");
    expect(detail).toHaveTextContent("This one uses 27% of the space.");
    // The tokens are for who asks for them: folded
    expect(detail).not.toHaveTextContent("1,920");
    fireEvent.click(within(detail).getByRole("button", { name: "Technical details" }));
    expect(detail).toHaveTextContent("It reads 1,920 of the 7,168 tokens that fit.");
    expect(detail).toHaveTextContent("Instructions120 tokens");
    expect(detail).toHaveTextContent("Messages1,800 tokens");
    expect(detail).not.toHaveTextContent("Summary of the earlier part");
    expect(detail).toHaveTextContent("Near 80 % the AI summarizes the oldest messages by itself");
    expect(screen.getByTestId("chat-context-nothing")).toBeInTheDocument();
    expect(screen.getByTestId("chat-context-summarize")).toBeDisabled();
  });

  it("offers to summarize with what it costs, and closes once it is done", async () => {
    const onSummarize = vi.fn(() => Promise.resolve(true));
    renderIntl(
      <ContextMeter context={NEAR} working={false} nothing={false} onSummarize={onSummarize} />,
    );
    fireEvent.click(screen.getByTestId("chat-context-meter"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("About 2 credits");
    fireEvent.click(within(dialog).getByTestId("chat-context-summarize"));
    expect(onSummarize).toHaveBeenCalledTimes(1);
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
  });

  it("says Free when a summary costs nothing, and the manual wording without the summary by itself", () => {
    renderIntl(
      <ContextMeter
        context={{ ...NEAR, summaryCredits: 0, autoSummary: false }}
        working={false}
        nothing={false}
        onSummarize={vi.fn()}
      />,
    );
    fireEvent.click(screen.getByTestId("chat-context-meter"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Free");
    expect(dialog).toHaveTextContent("When it is full, summarize it to go on.");
  });
});

describe("the note over the box", () => {
  it("shows nothing while there is room, warns near the summary with its cost, and says when it is full", () => {
    const { rerender } = renderIntl(
      <ContextNote context={context()} full={false} working={false} onSummarize={vi.fn()} />,
    );
    expect(screen.queryByTestId("chat-context-note")).not.toBeInTheDocument();
    rerender(<ContextNote context={NEAR} full={false} working={false} onSummarize={vi.fn()} />);
    expect(screen.getByTestId("chat-context-note")).toHaveTextContent(
      "This conversation is almost full. When you go on, the AI will summarize the oldest messages (about 2 credits).",
    );
    rerender(<ContextNote context={NEAR} full working={false} onSummarize={vi.fn()} />);
    expect(screen.getByTestId("chat-context-note")).toHaveTextContent(
      "This conversation is full: summarize it to go on, or start a new one.",
    );
    expect(screen.getByTestId("chat-context-now")).toBeEnabled();
    // The first question of a new conversation: nothing to summarize, the question is too long
    rerender(<ContextNote context={null} full working={false} onSummarize={vi.fn()} />);
    expect(screen.getByTestId("chat-context-note")).toHaveTextContent(
      "The question does not fit in what the AI can read at once: write it shorter.",
    );
    expect(screen.queryByTestId("chat-context-now")).not.toBeInTheDocument();
  });
});

describe("the line of the summary", () => {
  it("says what it cost and opens the summary", () => {
    renderIntl(<SummaryDivider summary={SUMMARY} />);
    const line = screen.getByTestId("chat-summary");
    expect(line).toHaveTextContent("The AI summarized the earlier part · 2 credits");
    expect(line).not.toHaveAttribute("open");
    fireEvent.click(within(line).getByText("The AI summarized the earlier part", { exact: false }));
    expect(line).toHaveAttribute("open");
    expect(line).toHaveTextContent(SUMMARY.text);
  });
});

describe("the context in the chat", () => {
  it("puts the line after the last message the summary covers", () => {
    draw({ conversation: conversation({ summary: SUMMARY }), context: context() });
    const thread = screen.getByTestId("chat-thread");
    const line = within(thread).getByTestId("chat-summary");
    const answers = within(thread).getAllByTestId("chat-answer");
    expect(answers[0]?.compareDocumentPosition(line)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
    expect(answers[1]?.compareDocumentPosition(line)).toBe(Node.DOCUMENT_POSITION_PRECEDING);
  });

  it("summarizes from the note: reads the context and the conversation again", async () => {
    const after = context({
      used: 3920,
      percent: 55,
      parts: { instructions: 120, summary: 200, messages: 3600 },
    });
    actions.summarize.mockResolvedValue({ ok: true, credits: 2, context: after });
    actions.reload.mockResolvedValue({
      ok: true,
      conversation: conversation({ summary: SUMMARY }),
      available: 48,
    });
    draw({ conversation: conversation(), context: NEAR });
    expect(screen.getByTestId("chat-context-meter")).toHaveTextContent("77%");
    expect(screen.queryByTestId("chat-summary")).not.toBeInTheDocument();
    fireEvent.click(screen.getByTestId("chat-context-now"));
    expect(actions.summarize).toHaveBeenCalledWith("c-1", "standard");
    expect(await screen.findByTestId("chat-summary")).toBeInTheDocument();
    expect(screen.getByTestId("chat-context-meter")).toHaveTextContent("55%");
    expect(screen.queryByTestId("chat-context-note")).not.toBeInTheDocument();
    expect(actions.reload).toHaveBeenCalledWith("c-1");
    expect(screen.getByTestId("chat-available")).toHaveTextContent("48 credits left");
  });

  it("shows the summary the backend finished after the web stopped waiting, without an error", async () => {
    const after = context({
      used: 3920,
      percent: 55,
      parts: { instructions: 120, summary: 200, messages: 3600 },
    });
    actions.summarize.mockResolvedValue({ view: { kind: "unavailable" } });
    actions.context.mockResolvedValue({ ok: true, context: after });
    actions.reload.mockResolvedValue({
      ok: true,
      conversation: conversation({ summary: SUMMARY }),
      available: 48,
    });
    draw({ conversation: conversation(), context: NEAR });
    fireEvent.click(screen.getByTestId("chat-context-now"));
    expect(await screen.findByTestId("chat-summary")).toBeInTheDocument();
    expect(screen.getByTestId("chat-context-meter")).toHaveTextContent("55%");
    expect(screen.queryByRole("alert", { name: /went wrong/ })).not.toBeInTheDocument();
    expect(screen.queryByText("Something went wrong. Try again.")).not.toBeInTheDocument();
  });

  it("does not show the meter in a conversation shared with me", () => {
    draw({ conversation: conversation({ readOnly: true }), context: NEAR });
    expect(screen.queryByTestId("chat-context-meter")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chat-context-note")).not.toBeInTheDocument();
  });
});
