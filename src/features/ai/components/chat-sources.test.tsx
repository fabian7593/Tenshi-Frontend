// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ChatAttachment, ConversationView } from "../chat-rules";
import { KNOWLEDGE_CHOICE_KEY, type KnowledgeRule, type KnowledgeView } from "../knowledge-rules";
import type { ChatSources } from "./chat-screen";

const { attachments } = vi.hoisted(() => ({
  attachments: { list: vi.fn(), extracted: vi.fn(), remove: vi.fn(), save: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/ai/chat",
}));
vi.mock("../actions/chat", () => ({
  conversationsAction: vi.fn(() => Promise.resolve({ ok: false })),
  stopAnswerAction: vi.fn(() => Promise.resolve({ ok: true, stopped: true })),
  reloadConversationAction: vi.fn(),
  renameConversationAction: vi.fn(),
  deleteConversationAction: vi.fn(),
  feedbackAction: vi.fn(),
}));
vi.mock("../actions/attachments", () => ({
  attachmentsAction: attachments.list,
  attachExtractedAction: attachments.extracted,
  removeAttachmentAction: attachments.remove,
  saveAttachmentAction: attachments.save,
}));
vi.mock("../actions/sources", () => ({
  extractionAction: vi.fn(),
  sourceLimitsAction: vi.fn(),
}));

vi.mock("../actions/context", () => ({
  contextAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
  summarizeAction: vi.fn(() => Promise.resolve({ view: { kind: "refused" } })),
}));

import { ChatScreen } from "./chat-screen";

const encoder = new TextEncoder();
const piece = (event: string, data: unknown) =>
  encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);

function liveAnswer(events: [string, unknown][]) {
  return () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        for (const [event, data] of events) controller.enqueue(piece(event, data));
        controller.close();
      },
    });
    return Promise.resolve(
      new Response(body, { headers: { "content-type": "text/event-stream; charset=utf-8" } }),
    );
  };
}

const NOTHING_FOUND: [string, unknown][] = [
  [
    "done",
    {
      conversation_id: null,
      message_id: null,
      answer: "Nothing found.",
      finish_reason: "no_sources",
      credits: 0,
      citations: [],
      knowledge: ["sources"],
    },
  ],
];

const ANSWERED: [string, unknown][] = [
  ["start", { conversation_id: "c-5" }],
  ["delta", { text: "Hello there." }],
  [
    "done",
    {
      conversation_id: "c-5",
      message_id: 8,
      answer: "Hello there.",
      finish_reason: "stop",
      credits: 1,
      citations: [],
    },
  ],
];

const choose = (over: Partial<KnowledgeRule> = {}): KnowledgeRule => ({
  mode: "choice",
  default: true,
  available: true,
  unavailableReason: null,
  locked: false,
  value: true,
  ...over,
});

/** "Files first", each kind left to the person; the web off to start, 1 credit a search. */
/** The app has its own test (chat-app.test.tsx): here its model is not fit. */
const NO_APP: KnowledgeRule = choose({
  available: false,
  unavailableReason: "model_not_fit",
  locked: true,
  value: false,
});
const KNOWLEDGE: KnowledgeView = {
  rules: {
    sources: choose(),
    general: choose(),
    web: choose({ default: false, value: false }),
    app: NO_APP,
  },
  appLevel: "approve",
  appTiers: {},
  scope: "company",
  custom: false,
  canEdit: false,
  webCredits: 1,
  webSource: "web",
  updatedAt: null,
  files: null,
};

const SOURCES: ChatSources = {
  attachments: true,
  canSave: true,
  href: "/ai/sources",
  attached: [],
};

const draw = (
  props: {
    sources?: ChatSources;
    conversation?: ConversationView | null;
    knowledge?: KnowledgeView | null;
  } = {},
) =>
  renderIntl(
    <ChatScreen
      conversation={props.conversation ?? null}
      rows={props.conversation ? [props.conversation] : []}
      tiers={["standard"]}
      available={50}
      feedback={null}
      rights={{ rename: true, remove: true }}
      {...(props.sources === undefined ? {} : { sources: props.sources })}
      knowledge={props.knowledge === undefined ? KNOWLEDGE : props.knowledge}
    />,
  );

const ask = (text: string) => {
  fireEvent.change(screen.getByTestId("chat-input"), { target: { value: text } });
  fireEvent.click(screen.getByTestId("chat-send"));
};

const sentBody = (call: number) =>
  JSON.parse(String((fetchMock.mock.calls[call] as [string, RequestInit])[1].body)) as Record<
    string,
    unknown
  >;

const fetchMock = vi.fn();
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  Element.prototype.scrollIntoView = vi.fn();
  window.history.replaceState(null, "", "/ai/chat");
  window.localStorage.clear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("the sources in the chat", () => {
  it("shows nothing over the box without what the AI may use nor attachments", () => {
    draw({ knowledge: null });
    expect(screen.queryByTestId("chat-context")).not.toBeInTheDocument();
  });

  it("uses the files first by default, lets the person add the web, and remembers it on this device", async () => {
    fetchMock.mockImplementation(liveAnswer(ANSWERED));
    draw({ sources: SOURCES });
    const toggle = screen.getByTestId("chat-knowledge");
    expect(toggle).toHaveTextContent("Uses: Files first");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    const panel = screen.getByTestId("chat-knowledge-panel");
    expect(panel).toHaveTextContent("1 credit per search");
    const web = within(panel).getByRole("switch", { name: "Web" });
    expect(web).toHaveAttribute("aria-checked", "false");
    fireEvent.click(web);
    expect(web).toHaveAttribute("aria-checked", "true");
    expect(toggle).toHaveTextContent("Uses: Files first + web");
    expect(JSON.parse(window.localStorage.getItem(KNOWLEDGE_CHOICE_KEY) ?? "{}")).toEqual({
      web: true,
    });
    ask("Hello?");
    await screen.findByTestId("chat-answer");
    expect(sentBody(0)).toMatchObject({
      message: "Hello?",
      use: { sources: true, general: true, web: true },
    });
  });

  it("shows a lock on what the company decides, hides what does not exist, and keeps one kind on", async () => {
    fetchMock.mockImplementation(liveAnswer(ANSWERED));
    draw({
      sources: SOURCES,
      knowledge: {
        ...KNOWLEDGE,
        rules: {
          sources: choose(),
          general: choose({ mode: "off", default: false, locked: true, value: false }),
          web: choose({
            mode: "off",
            available: false,
            unavailableReason: "no_provider",
            locked: true,
            value: false,
          }),
          app: NO_APP,
        },
      },
    });
    const toggle = screen.getByTestId("chat-knowledge");
    expect(toggle).toHaveTextContent("Uses: Only the files");
    fireEvent.click(toggle);
    const panel = screen.getByTestId("chat-knowledge-panel");
    expect(within(panel).queryByRole("switch", { name: "Web" })).not.toBeInTheDocument();
    const general = within(panel).getByRole("switch", { name: "General knowledge" });
    expect(general).toBeDisabled();
    expect(
      within(screen.getByTestId("chat-knowledge-general")).getByText("Set by your company"),
    ).toBeInTheDocument();
    // The last kind on cannot be turned off
    expect(within(panel).getByRole("switch", { name: "Our files" })).toBeDisabled();
    ask("Hello?");
    await screen.findByTestId("chat-answer");
    // Only the kinds the person may choose are sent: a value against a lock is refused by the backend
    expect(sentBody(0).use).toEqual({ sources: true });
  });

  it("3.2.5: a company without files says so before the question, with where to add them", () => {
    const { unmount } = draw({ sources: SOURCES, knowledge: { ...KNOWLEDGE, files: 0 } });
    const note = screen.getByTestId("chat-no-files");
    expect(note).toHaveTextContent("This company has no files yet");
    expect(within(note).getByRole("link", { name: "Add a file" })).toHaveAttribute(
      "href",
      "/ai/sources",
    );
    unmount();
    // Whoever cannot add files is told who can
    draw({ sources: { ...SOURCES, href: null }, knowledge: { ...KNOWLEDGE, files: 0 } });
    expect(screen.getByTestId("chat-no-files")).toHaveTextContent(
      "Ask whoever runs the company to add the files.",
    );
  });

  it("3.2.5: with files, or with the files off, there is no notice", () => {
    const { unmount } = draw({ sources: SOURCES, knowledge: { ...KNOWLEDGE, files: 3 } });
    expect(screen.queryByTestId("chat-no-files")).not.toBeInTheDocument();
    unmount();
    window.localStorage.setItem(KNOWLEDGE_CHOICE_KEY, JSON.stringify({ sources: false }));
    draw({ sources: SOURCES, knowledge: { ...KNOWLEDGE, files: 0 } });
    expect(screen.queryByTestId("chat-no-files")).not.toBeInTheDocument();
  });

  it("says when the files have nothing, charges nothing, and lets the AI answer with what it knows", async () => {
    window.localStorage.setItem(KNOWLEDGE_CHOICE_KEY, JSON.stringify({ general: false }));
    fetchMock.mockImplementationOnce(liveAnswer(NOTHING_FOUND));
    fetchMock.mockImplementationOnce(liveAnswer(ANSWERED));
    draw({ sources: SOURCES });
    expect(screen.getByTestId("chat-knowledge")).toHaveTextContent("Uses: Only the files");
    ask("Who won the match?");
    const note = await screen.findByTestId("chat-no-sources");
    expect(note).toHaveTextContent("Nothing about this in the sources");
    expect(screen.queryByTestId("chat-answer")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chat-cost")).not.toBeInTheDocument();
    expect(within(note).getByRole("link", { name: "Add a file" })).toHaveAttribute(
      "href",
      "/ai/sources",
    );
    fireEvent.click(within(note).getByTestId("chat-ask-general"));
    await screen.findByTestId("chat-answer");
    expect(sentBody(1)).toMatchObject({
      message: "Who won the match?",
      use: { sources: true, general: true, web: false },
    });
    // The question shows once: the one that found nothing was never stored
    expect(screen.getAllByTestId("chat-question")).toHaveLength(1);
    expect(screen.queryByTestId("chat-no-sources")).not.toBeInTheDocument();
  });

  it("4d: shows the message out of bounds as not saved, with what the check of the rules cost", async () => {
    fetchMock.mockImplementationOnce(
      liveAnswer([
        [
          "done",
          {
            conversation_id: null,
            message_id: null,
            answer: "I can only help with matters of Bakery.",
            finish_reason: "out_of_bounds",
            credits: 1,
            rules_credits: 1,
            citations: [],
            knowledge: [],
            stopped: { rule: "off_topic", stage: "question" },
          },
        ],
      ]),
    );
    draw({ sources: SOURCES });
    ask("Who won the match?");
    const answer = await screen.findByTestId("chat-answer");
    expect(answer).toHaveTextContent("I can only help with matters of Bakery.");
    expect(within(answer).getByTestId("chat-out-of-bounds")).toHaveTextContent(
      "Outside the rules of the company: this question was not saved.",
    );
    expect(within(answer).queryByTestId("chat-not-in-files")).not.toBeInTheDocument();
    expect(within(answer).getByTestId("chat-cost")).toHaveTextContent("1 credit");
    // Nothing was stored: the address stays the one of a new conversation
    expect(window.location.pathname).toBe("/ai/chat");
  });

  it("offers no general answer when the company keeps it off", async () => {
    fetchMock.mockImplementationOnce(liveAnswer(NOTHING_FOUND));
    draw({
      sources: SOURCES,
      knowledge: {
        ...KNOWLEDGE,
        rules: {
          ...KNOWLEDGE.rules,
          general: choose({ mode: "off", default: false, locked: true, value: false }),
        },
      },
    });
    ask("Who won the match?");
    const note = await screen.findByTestId("chat-no-sources");
    expect(note).toHaveTextContent("Nothing was charged. Add the file that has the answer.");
    expect(within(note).queryByTestId("chat-ask-general")).not.toBeInTheDocument();
  });

  it("says when the search of the web failed", async () => {
    fetchMock.mockImplementation(() =>
      Promise.resolve(
        Response.json({ view: { kind: "unavailable", reason: "web_failed" } }, { status: 503 }),
      ),
    );
    draw({ sources: SOURCES });
    ask("Prices today?");
    expect(
      await screen.findByText(
        "The search of the web did not answer. Ask again, or turn the web off.",
      ),
    ).toBeInTheDocument();
  });

  it("says an answer is not in the files, and opens a page of the web in a new tab", () => {
    draw({
      sources: SOURCES,
      conversation: {
        id: "c-2",
        title: "Prices",
        updatedAt: new Date().toISOString(),
        answering: false,
        readOnly: false,
        summary: null,
        messages: [
          {
            id: 1,
            role: "user",
            kind: "message",
            content: "Croissant prices?",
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
          },
          {
            id: 2,
            role: "assistant",
            kind: "message",
            content: "Around 1 500 colones [1].",
            credits: 3,
            tokens: { input: 200, output: 40 },
            citations: [
              {
                n: 1,
                title: "Bakery prices",
                source: "example.com",
                excerpt: "A croissant costs 1 500 colones.",
                fromAgency: false,
                attachment: false,
                web: true,
                url: "https://example.com/prices",
              },
            ],
            feedback: null,
            knowledge: ["sources", "general", "web"],
            webCredits: 1,
            rulesCredits: 0,
            outOfBounds: null,
            tools: [],
            cards: [],
            unconfirmed: false,
            runId: null,
            run: null,
            task: null,
          },
        ],
      },
    });
    expect(screen.getByTestId("chat-not-in-files")).toHaveTextContent(
      "Not in your files: the AI answered with what it knows.",
    );
    const link = screen.getByTestId("chat-source-web");
    expect(link).toHaveAttribute("href", "https://example.com/prices");
    expect(link).toHaveAttribute("target", "_blank");
    expect(link).toHaveAttribute("rel", "noopener noreferrer");
    expect(link).toHaveTextContent("Bakery prices · example.com");
  });

  it("opens the passage a citation read", () => {
    draw({
      sources: SOURCES,
      conversation: {
        id: "c-1",
        title: "Returns",
        updatedAt: new Date().toISOString(),
        answering: false,
        readOnly: false,
        summary: null,
        messages: [
          {
            id: 1,
            role: "user",
            kind: "message",
            content: "Returns?",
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
          },
          {
            id: 2,
            role: "assistant",
            kind: "message",
            content: "Within 7 days [1].",
            credits: 2,
            tokens: null,
            citations: [
              {
                n: 1,
                title: "Returns policy",
                source: "returns.pdf",
                excerpt: "Sealed products may be returned within 7 days.",
                fromAgency: true,
                attachment: false,
                web: false,
                url: null,
              },
            ],
            feedback: null,
            knowledge: ["sources"],
            webCredits: 0,
            rulesCredits: 0,
            outOfBounds: null,
            tools: [],
            cards: [],
            unconfirmed: false,
            runId: null,
            run: null,
            task: null,
          },
        ],
      },
    });
    fireEvent.click(screen.getByRole("button", { name: "1: Returns policy" }));
    const dialog = screen.getByTestId("chat-cite-dialog");
    expect(dialog).toHaveTextContent("Returns policy");
    expect(dialog).toHaveTextContent("from the agency");
    expect(dialog).toHaveTextContent("Sealed products may be returned within 7 days.");
    expect(within(dialog).getByRole("link", { name: "See the sources" })).toBeInTheDocument();
  });

  it("shows the files of the conversation, saves a ready one in the sources and removes another", async () => {
    attachments.save.mockResolvedValue({ ok: true });
    attachments.remove.mockResolvedValue({ ok: true });
    const attached: ChatAttachment[] = [
      { id: 7, name: "contract.pdf", status: "indexed", chars: 4000 },
      { id: 8, name: "notes.md", status: "failed", chars: 0 },
    ];
    draw({
      sources: { ...SOURCES, attached },
      conversation: {
        id: "c-1",
        title: "Contract",
        updatedAt: new Date().toISOString(),
        answering: false,
        readOnly: false,
        summary: null,
        messages: [],
      },
    });
    const chips = screen.getAllByTestId("chat-attachment");
    expect(chips).toHaveLength(2);
    expect(within(chips[1] as HTMLElement).getByTestId("chat-attachment-status")).toHaveTextContent(
      "Failed",
    );
    expect(within(chips[1] as HTMLElement).queryByTestId("chat-attachment-save")).toBeNull();
    fireEvent.click(within(chips[0] as HTMLElement).getByTestId("chat-attachment-save"));
    await waitFor(() => {
      expect(screen.getAllByTestId("chat-attachment")).toHaveLength(1);
    });
    expect(attachments.save).toHaveBeenCalledWith("c-1", 7);
    fireEvent.click(screen.getByRole("button", { name: "Remove notes.md" }));
    await waitFor(() => {
      expect(screen.queryByTestId("chat-attachment")).not.toBeInTheDocument();
    });
    expect(attachments.remove).toHaveBeenCalledWith("c-1", 8);
  });

  it("hides Save in the sources from who may not fill them", () => {
    draw({
      sources: {
        ...SOURCES,
        canSave: false,
        attached: [{ id: 7, name: "contract.pdf", status: "indexed", chars: 4000 }],
      },
      conversation: {
        id: "c-1",
        title: "Contract",
        updatedAt: new Date().toISOString(),
        answering: false,
        readOnly: false,
        summary: null,
        messages: [],
      },
    });
    expect(screen.queryByTestId("chat-attachment-save")).not.toBeInTheDocument();
  });
});
