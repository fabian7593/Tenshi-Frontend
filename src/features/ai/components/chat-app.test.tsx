// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { plainMessage, type ChatMessage, type ConversationView } from "../chat-rules";
import { runFromAnswer, type RunView } from "../agents-rules";
import type { KnowledgeRule, KnowledgeView } from "../knowledge-rules";

/** 5b: the chat uses the app. What it reads shows live; what it wants to change waits in the conversation. */

const { actions } = vi.hoisted(() => ({
  actions: { reload: vi.fn(), decide: vi.fn(), read: vi.fn(), retry: vi.fn(), close: vi.fn() },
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
  contextAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
  summarizeAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
}));
vi.mock("../actions/agents", () => ({
  continueRunAction: actions.decide,
  closeRunAction: actions.close,
  retryRunAction: actions.retry,
  readRunAction: actions.read,
}));

import { ChatScreen } from "./chat-screen";

const encoder = new TextEncoder();
const piece = (event: string, data: unknown) =>
  encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

/** A live answer written by hand: the test says when each piece comes. */
function byHand() {
  let out: ReadableStreamDefaultController<Uint8Array> | null = null;
  const body = new ReadableStream<Uint8Array>({
    start(controller) {
      out = controller;
    },
  });
  return {
    response: () =>
      Promise.resolve(
        new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8" } }),
      ),
    send: (event: string, data: unknown) => out?.enqueue(piece(event, data)),
    end: () => out?.close(),
  };
}

const choose = (over: Partial<KnowledgeRule> = {}): KnowledgeRule => ({
  mode: "choice",
  default: true,
  available: true,
  unavailableReason: null,
  locked: false,
  value: true,
  ...over,
});
const KNOWLEDGE: KnowledgeView = {
  rules: {
    sources: choose({ available: false, unavailableReason: "no_rag", locked: true, value: false }),
    general: choose(),
    web: choose({ available: false, unavailableReason: "no_provider", locked: true, value: false }),
    app: choose(),
  },
  appLevel: "approve",
  appTiers: { standard: true, advanced: false },
  scope: "company",
  custom: false,
  canEdit: false,
  webCredits: 0,
  webSource: "web",
  updatedAt: null,
  files: null,
};

const WAITING = {
  id: "r-1",
  name: "chat",
  conversation_id: "c-1",
  status: "paused",
  pause: {
    reason: "approval",
    message: "approval",
    detail: {
      tool: "organization_invite",
      arguments: { email: "ana@example.com", role_code: "member" },
      operation: "POST /organization_invitation/add",
    },
  },
  credits: 4,
  created_date: "2026-12-15T10:00:00.000Z",
};
const waitingRun = (over: Partial<RunView> = {}): RunView => {
  const run = runFromAnswer(WAITING);
  if (run === null) throw new Error("The run of the test is broken");
  return { ...run, ...over };
};

const conversation = (messages: ChatMessage[], readOnly = false): ConversationView => ({
  id: "c-1",
  title: "The team",
  updatedAt: new Date().toISOString(),
  answering: false,
  readOnly,
  summary: null,
  messages,
});
const runMessage = (run: RunView | null): ChatMessage => ({
  ...plainMessage("assistant", "", "run"),
  id: 2,
  runId: "r-1",
  run,
});

const draw = (opened: ConversationView | null = null, tiers: readonly string[] = ["standard"]) =>
  renderIntl(
    <ChatScreen
      conversation={opened}
      rows={opened === null ? [] : [opened]}
      tiers={tiers}
      available={50}
      feedback={null}
      rights={{ rename: true, remove: true }}
      knowledge={KNOWLEDGE}
      canDecide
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
  window.localStorage.clear();
  window.history.replaceState(null, "", "/ai/chat");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("the chat uses the app (P16)", () => {
  it("says what it uses, shows each tool live and, under the answer, what it read", async () => {
    const live = byHand();
    fetchMock.mockImplementation(live.response);
    draw();
    expect(screen.getByTestId("chat-knowledge")).toHaveTextContent(
      "Uses: General knowledge + the app",
    );
    ask("Who is in my team?");
    live.send("start", { conversation_id: "c-1" });
    live.send("delta", { text: "Let me look." });
    live.send("tool", { name: "organization_members", status: "running" });
    const tools = await screen.findByTestId("chat-live-tools");
    expect(tools).toHaveTextContent("In the app: List the members…");
    // What it said before the tool is not the answer
    expect(screen.getByTestId("chat-live")).not.toHaveTextContent("Let me look.");
    live.send("tool", { name: "organization_members", status: "ok" });
    await waitFor(() => {
      expect(tools).not.toHaveTextContent("…");
    });
    live.send("delta", { text: "You are two." });
    live.send("done", {
      conversation_id: "c-1",
      message_id: 2,
      answer: "You are two.",
      finish_reason: "stop",
      credits: 4,
      citations: [],
      knowledge: ["general", "app"],
      tools: [{ name: "organization_members", status: "ok" }],
      run: null,
    });
    const answer = await screen.findByTestId("chat-answer", undefined, { timeout: 4000 });
    expect(answer).toHaveTextContent("You are two.");
    expect(within(answer).getByTestId("chat-used-app")).toHaveTextContent(
      "It used the app: List the members",
    );
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(JSON.parse(init.body as string)).toEqual(
      expect.objectContaining({ use: { general: true, app: true } }),
    );
  });

  it("a change waits in the conversation with exactly what it will do; approving it brings its answer", async () => {
    const live = byHand();
    const events = byHand();
    fetchMock.mockImplementation((url: string) =>
      url.includes("/events") ? events.response() : live.response(),
    );
    draw();
    ask("Invite ana@example.com");
    live.send("start", { conversation_id: "c-1" });
    live.send("tool", { name: "organization_invite", status: "running" });
    live.send("tool", { name: "organization_invite", status: "awaiting_approval" });
    live.send("done", {
      conversation_id: "c-1",
      message_id: null,
      answer: "",
      finish_reason: "awaiting_approval",
      credits: 4,
      citations: [],
      tools: [],
      run: WAITING,
    });
    const card = await screen.findByTestId("chat-run");
    expect(card).toHaveTextContent("Invite a member");
    expect(card).toHaveTextContent("ana@example.com");
    // The route of the app is for the page of the run
    expect(card).not.toHaveTextContent("POST");
    expect(screen.getByTestId("chat-available")).toHaveTextContent("46 credits left");
    expect(screen.queryByTestId("chat-again")).not.toBeInTheDocument();

    actions.decide.mockResolvedValue({
      ok: true,
      run: waitingRun({ status: "queued", pause: null }),
    });
    const answered: ChatMessage = {
      ...plainMessage("assistant", "I invited them."),
      id: 3,
      runId: "r-1",
      credits: 6,
      tools: [{ name: "organization_invite", status: "ok" }],
    };
    const ended = waitingRun({ status: "completed", pause: null, output: "I invited them." });
    actions.reload.mockResolvedValue({
      ok: true,
      available: 44,
      conversation: conversation([
        { ...plainMessage("user", "Invite ana@example.com"), id: 1 },
        runMessage(ended),
        answered,
      ]),
    });
    fireEvent.click(within(card).getByTestId("ai-run-approve"));
    await waitFor(() => {
      expect(actions.decide).toHaveBeenCalledWith("r-1", { approve: true });
    });
    await waitFor(() => {
      expect(screen.getByTestId("chat-run-state")).toHaveTextContent("Working");
    });
    events.send("done", {
      ...WAITING,
      status: "completed",
      pause: null,
      output: "I invited them.",
    });
    const answer = await screen.findByTestId("chat-answer");
    expect(answer).toHaveTextContent("I invited them.");
    expect(answer).toHaveTextContent("It used the app: Invite a member");
    expect(actions.reload).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId("chat-run-state")).toHaveTextContent("Done");
    expect(screen.getByTestId("chat-available")).toHaveTextContent("44 credits left");
    // What was done in the app is not asked again
    expect(screen.queryByTestId("chat-again")).not.toBeInTheDocument();
  });

  it("a conversation opened again shows the change that still waits; a rejected one says it was not done", () => {
    draw(
      conversation([{ ...plainMessage("user", "Invite Ana"), id: 1 }, runMessage(waitingRun())]),
    );
    expect(screen.getByTestId("ai-run-reject")).toBeInTheDocument();
    expect(screen.getByTestId("chat-run-open")).toHaveAttribute("href", "/ai/runs/r-1");
    // Opening it does not read the conversation again
    expect(actions.reload).not.toHaveBeenCalled();
  });

  it("an approval says when the AI read a text of other people first, and nothing when it did not", () => {
    const { pause } = waitingRun();
    const warned = (warning?: string) =>
      runMessage(
        waitingRun({ pause: pause && { ...pause, detail: { ...pause.detail, warning } } }),
      );
    const { unmount } = draw(conversation([warned("suspicious")]));
    const notice = screen.getByTestId("ai-run-warning");
    expect(notice).toHaveTextContent("It read a suspicious text");
    // It is said before the buttons, and announced at once
    expect(notice.closest('[role="alert"]')).not.toBeNull();
    unmount();
    draw(conversation([warned()]));
    expect(screen.getByTestId("ai-run-approve")).toBeInTheDocument();
    expect(screen.queryByTestId("ai-run-warning")).not.toBeInTheDocument();
  });

  it("an approval never shows the route of the API, and a change asked in it goes back to the AI", async () => {
    actions.decide.mockResolvedValue({ ok: true, run: waitingRun() });
    draw(conversation([runMessage(waitingRun())]));
    expect(screen.getByTestId("ai-run-call")).not.toHaveTextContent("organization_invitation");
    expect(screen.getByTestId("ai-run-call")).not.toHaveTextContent("POST");
    fireEvent.click(screen.getByTestId("ai-run-changes"));
    expect(screen.getByTestId("ai-run-changes-send")).toBeDisabled();
    fireEvent.change(screen.getByTestId("ai-run-changes-text"), {
      target: { value: " as an administrator " },
    });
    fireEvent.click(screen.getByTestId("ai-run-changes-send"));
    await waitFor(() => {
      expect(actions.decide).toHaveBeenCalledWith("r-1", {
        approve: false,
        changes: "as an administrator",
      });
    });
    // The box closes: the new proposal shows its buttons
    expect(await screen.findByTestId("ai-run-approve")).toBeInTheDocument();
  });

  it("a rejected change says under the answer that it was not approved", () => {
    draw(
      conversation([
        { ...plainMessage("user", "Invite Ana"), id: 1 },
        runMessage(waitingRun({ status: "completed", pause: null })),
        {
          ...plainMessage("assistant", "I did not invite them."),
          id: 3,
          runId: "r-1",
          tools: [{ name: "organization_invite", status: "rejected" }],
        },
      ]),
    );
    expect(screen.getByTestId("chat-rejected-app")).toHaveTextContent(
      "You did not approve: Invite a member",
    );
    expect(screen.queryByTestId("chat-used-app")).not.toBeInTheDocument();
  });

  it("an answer that says it did something it did not: it is written again, and if it insists the app says so", async () => {
    const live = byHand();
    fetchMock.mockImplementation(live.response);
    draw();
    ask("Invite ana@example.com");
    live.send("start", { conversation_id: "c-1" });
    live.send("delta", { text: "Ana has been invited." });
    expect(await screen.findByText(/Ana has been invited/)).toBeInTheDocument();
    live.send("restart", {});
    await waitFor(() => {
      expect(screen.getByTestId("chat-live")).not.toHaveTextContent("Ana has been invited");
    });
    live.send("done", {
      conversation_id: "c-1",
      message_id: 2,
      answer: "I have invited Ana.",
      finish_reason: "stop",
      credits: 4,
      citations: [],
      tools: [],
      run: null,
      unconfirmed: true,
    });
    expect(await screen.findByTestId("chat-unconfirmed")).toHaveTextContent(
      "Nothing was changed in the app with this answer, even if it says so.",
    );
  });

  it("in a conversation of another person the change is only told, without its buttons", () => {
    draw(conversation([{ ...plainMessage("user", "Invite Ana"), id: 1 }, runMessage(null)], true));
    expect(screen.getByTestId("chat-run-other")).toBeInTheDocument();
    expect(screen.queryByTestId("ai-run-approve")).not.toBeInTheDocument();
  });

  it("with a level of AI whose model may not use the app, the chat does not offer it", () => {
    draw(null, ["advanced"]);
    expect(screen.getByTestId("chat-knowledge")).toHaveTextContent("Uses: General knowledge");
    expect(screen.getByTestId("chat-knowledge")).not.toHaveTextContent("the app");
  });
});
