// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { SOURCES_CHOICE_KEY, type ChatAttachment, type ConversationView } from "../chat-rules";
import type { ChatSources } from "./chat-screen";

const { attachments } = vi.hoisted(() => ({
  attachments: { list: vi.fn(), extracted: vi.fn(), remove: vi.fn(), save: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/ai/chat",
}));
vi.mock("../actions/chat", () => ({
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

const SOURCES: ChatSources = {
  on: true,
  attachments: true,
  canSave: true,
  href: "/ai/sources",
  attached: [],
};

const draw = (props: { sources?: ChatSources; conversation?: ConversationView | null } = {}) =>
  renderIntl(
    <ChatScreen
      conversation={props.conversation ?? null}
      rows={props.conversation ? [props.conversation] : []}
      tiers={["standard"]}
      available={50}
      feedback={null}
      rights={{ rename: true, remove: true }}
      {...(props.sources === undefined ? {} : { sources: props.sources })}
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
  it("has no switch nor attach without the module rag", () => {
    draw();
    expect(screen.queryByTestId("chat-context")).not.toBeInTheDocument();
  });

  it("asks without the sources until the person turns them on, and remembers it on this device", async () => {
    fetchMock.mockImplementation(liveAnswer(ANSWERED));
    draw({ sources: SOURCES });
    const toggle = screen.getByRole("switch", { name: "Use the sources" });
    expect(toggle).toHaveAttribute("aria-checked", "false");
    expect(screen.getByTestId("chat-sources-note")).toHaveTextContent(
      "The AI answers without the files of the company.",
    );
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(window.localStorage.getItem(SOURCES_CHOICE_KEY)).toBe("on");
    ask("Hello?");
    await screen.findByTestId("chat-answer");
    expect(sentBody(0)).toMatchObject({ message: "Hello?", sources: true });
  });

  it("says when the sources have nothing, charges nothing, and asks again without them", async () => {
    window.localStorage.setItem(SOURCES_CHOICE_KEY, "on");
    fetchMock.mockImplementationOnce(liveAnswer(NOTHING_FOUND));
    fetchMock.mockImplementationOnce(liveAnswer(ANSWERED));
    draw({ sources: SOURCES });
    ask("Who won the match?");
    const note = await screen.findByTestId("chat-no-sources");
    expect(note).toHaveTextContent("Nothing about this in the sources");
    expect(screen.queryByTestId("chat-answer")).not.toBeInTheDocument();
    expect(screen.queryByTestId("chat-cost")).not.toBeInTheDocument();
    expect(within(note).getByRole("link", { name: "Add a file" })).toHaveAttribute(
      "href",
      "/ai/sources",
    );
    fireEvent.click(within(note).getByTestId("chat-ask-without"));
    await screen.findByTestId("chat-answer");
    expect(sentBody(1)).toMatchObject({ message: "Who won the match?", sources: false });
    // The question shows once: the one that found nothing was never stored
    expect(screen.getAllByTestId("chat-question")).toHaveLength(1);
    expect(screen.queryByTestId("chat-no-sources")).not.toBeInTheDocument();
  });

  it("opens the passage a citation read", () => {
    draw({
      sources: SOURCES,
      conversation: {
        id: "c-1",
        title: "Returns",
        updatedAt: new Date().toISOString(),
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
              },
            ],
            feedback: null,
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
        readOnly: false,
        summary: null,
        messages: [],
      },
    });
    expect(screen.queryByTestId("chat-attachment-save")).not.toBeInTheDocument();
  });
});
