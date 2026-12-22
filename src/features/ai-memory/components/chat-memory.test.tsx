// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { AnswerMemory, ChatMemorySettings } from "../memory-rules";

const actions = vi.hoisted(() => ({
  addMemoryAction: vi.fn(),
  editMemoryAction: vi.fn(),
  deleteMemoryAction: vi.fn(),
  deleteAllMemoryAction: vi.fn(),
  setMyMemoryAction: vi.fn(),
  setChatPrivateAction: vi.fn(),
  answerMemoryAction: vi.fn(),
  setCompanyMemoryAction: vi.fn(),
}));
vi.mock("../actions", () => actions);

import { ChatMemoryProvider, ChatMemoryToggle, useChatMemory } from "./chat-memory";
import { RememberedLine } from "./remembered-line";
import { RememberThis } from "./remember-this";

const settings = (over: Partial<ChatMemorySettings> = {}): ChatMemorySettings => ({
  mode: "explicit",
  active: true,
  maxChars: 300,
  conversationId: null,
  chatPrivate: false,
  ...over,
});

const remembered = (over: Partial<AnswerMemory> = {}): AnswerMemory => ({
  active: true,
  saved: [],
  refused: null,
  asked: null,
  only: false,
  known: false,
  forgotten: null,
  pending: false,
  credits: 0,
  ...over,
});

/** What the chat does before the first question of a new conversation. */
function FirstQuestion({ onTold }: { onTold: (told: boolean) => void }) {
  const memory = useChatMemory();
  return (
    <button
      type="button"
      onClick={() => {
        void memory?.beforeNew("new-chat-1").then(onTold);
      }}
    >
      Ask
    </button>
  );
}

describe("the memory in the chat", () => {
  beforeEach(() => {
    Object.values(actions).forEach((action) => action.mockReset());
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it("shows nothing without the memory, or while it is off for the person", () => {
    const { unmount } = renderIntl(
      <ChatMemoryProvider settings={null}>
        <ChatMemoryToggle conversationId={null} />
        <RememberThis text="I like tables" conversationId="c-1" messageId={3} />
      </ChatMemoryProvider>,
    );
    expect(screen.queryByRole("button")).toBeNull();
    unmount();
    renderIntl(
      <ChatMemoryProvider settings={settings({ active: false })}>
        <ChatMemoryToggle conversationId={null} />
        <RememberThis text="I like tables" conversationId="c-1" messageId={3} />
      </ChatMemoryProvider>,
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("a new chat made private is told to the backend before its first question", async () => {
    actions.setChatPrivateAction.mockResolvedValue({ ok: true, value: true });
    const told = vi.fn();
    renderIntl(
      <ChatMemoryProvider settings={settings()}>
        <ChatMemoryToggle conversationId={null} />
        <RememberThis text="I like tables" conversationId={null} messageId={null} />
        <FirstQuestion onTold={told} />
      </ChatMemoryProvider>,
    );
    const toggle = screen.getByRole("button", { name: "Do not use the memory in this chat" });
    expect(screen.getByRole("button", { name: "Remember this" })).toBeVisible();
    fireEvent.click(toggle);
    await waitFor(() => {
      expect(toggle).toHaveAttribute("aria-pressed", "true");
    });
    expect(screen.getByText("Private chat")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Remember this" })).toBeNull();
    // Nothing was told yet: the chat has no id until its first question
    expect(actions.setChatPrivateAction).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => {
      expect(told).toHaveBeenCalledWith(true);
    });
    expect(actions.setChatPrivateAction).toHaveBeenCalledWith({
      conversationId: "new-chat-1",
      private: true,
    });
  });

  it("a chat that is not private asks nothing before its first question", async () => {
    const told = vi.fn();
    renderIntl(
      <ChatMemoryProvider settings={settings()}>
        <FirstQuestion onTold={told} />
      </ChatMemoryProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Ask" }));
    await waitFor(() => {
      expect(told).toHaveBeenCalledWith(true);
    });
    expect(actions.setChatPrivateAction).not.toHaveBeenCalled();
  });

  it("Remember this starts from the message and keeps what the person leaves", async () => {
    actions.addMemoryAction.mockResolvedValue({
      ok: true,
      value: { id: 9, text: "I like tables", source: "asked", createdAt: "", updatedAt: "" },
    });
    renderIntl(
      <ChatMemoryProvider settings={settings({ conversationId: "c-1" })}>
        <RememberThis
          text="Please show it as a table, I like tables"
          conversationId="c-1"
          messageId={3}
        />
      </ChatMemoryProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: "Remember this" }));
    const box = await screen.findByTestId("memory-text");
    expect(box).toHaveValue("Please show it as a table, I like tables");
    fireEvent.change(box, { target: { value: "I like tables" } });
    fireEvent.click(screen.getByTestId("memory-save"));
    await waitFor(() => {
      expect(actions.addMemoryAction).toHaveBeenCalledWith({
        text: "I like tables",
        conversationId: "c-1",
        messageId: 3,
      });
    });
  });

  it("says what an answer kept, and Undo forgets it", async () => {
    actions.deleteMemoryAction.mockResolvedValue({ ok: true, value: null });
    renderIntl(
      <RememberedLine
        memory={remembered({ saved: [{ id: 5, text: "Prefers Spanish" }] })}
        messageId={40}
      />,
    );
    expect(screen.getByText("Remembered: Prefers Spanish")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Forgotten: Prefers Spanish")).toBeVisible();
    expect(actions.deleteMemoryAction).toHaveBeenCalledWith(5);
  });

  it("says why it did not keep what was asked, with the way to the memory when it is full", () => {
    renderIntl(<RememberedLine memory={remembered({ refused: "full" })} messageId={40} />);
    expect(screen.getByTestId("chat-memory-refused")).toHaveTextContent(
      "Not remembered. The memory is full: delete something first.",
    );
    expect(screen.getByRole("link", { name: "See what the AI remembers" })).toHaveAttribute(
      "href",
      "/account/memory",
    );
  });

  it("under a confirmation of the memory leaves only its button, without saying it again", async () => {
    actions.deleteMemoryAction.mockResolvedValue({ ok: true, value: null });
    renderIntl(
      <RememberedLine
        memory={remembered({ only: true, saved: [{ id: 5, text: "Buys bread on Mondays" }] })}
        messageId={40}
      />,
    );
    expect(screen.queryByText(/Remembered:/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Forgotten: Buys bread on Mondays")).toBeVisible();
  });

  it("offers nothing to undo of what it already knew, and says what is not there any more", () => {
    const { unmount } = renderIntl(
      <RememberedLine
        memory={remembered({ only: true, known: true, saved: [{ id: 5, text: "Likes tea" }] })}
        messageId={40}
      />,
    );
    expect(screen.queryByRole("button", { name: "Undo" })).toBeNull();
    unmount();
    renderIntl(
      <RememberedLine memory={remembered({ only: true, forgotten: "Likes tea" })} messageId={40} />,
    );
    expect(screen.getByTestId("chat-memory-undone")).toHaveTextContent("Forgotten: Likes tea");
  });

  it("with the memory of the person off, one button turns it on and keeps what they asked", async () => {
    actions.setMyMemoryAction.mockResolvedValue({ ok: true, value: true });
    actions.addMemoryAction.mockResolvedValue({
      ok: true,
      value: { id: 9, text: "Buys bread on Mondays" },
    });
    renderIntl(
      <ChatMemoryProvider settings={settings({ active: false, conversationId: "c-1" })}>
        <ChatMemoryToggle conversationId="c-1" />
        <RememberedLine
          memory={remembered({ only: true, refused: "off", asked: "Buys bread on Mondays" })}
          conversationId="c-1"
          messageId={40}
        />
      </ChatMemoryProvider>,
    );
    expect(screen.queryByTestId("chat-memory-private")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Turn the memory on and remember it" }));
    expect(await screen.findByText("Remembered: Buys bread on Mondays")).toBeVisible();
    expect(actions.setMyMemoryAction).toHaveBeenCalledWith(true);
    expect(actions.addMemoryAction).toHaveBeenCalledWith({
      text: "Buys bread on Mondays",
      conversationId: "c-1",
      messageId: 40,
    });
    // The chat knows it is on: it may be private from now on
    expect(screen.getByTestId("chat-memory-private")).toBeVisible();
  });

  it("offers no button when turning it on would not help: the company turned it off", () => {
    renderIntl(
      <ChatMemoryProvider settings={settings({ active: false })}>
        <RememberedLine memory={remembered({ refused: "company_off" })} messageId={40} />
      </ChatMemoryProvider>,
    );
    expect(screen.getByTestId("chat-memory-refused")).toHaveTextContent(
      "Not remembered. Your company turned the memory off.",
    );
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("in the automatic mode asks until the answer was looked at, then says what it kept and cost", async () => {
    vi.useFakeTimers();
    actions.answerMemoryAction
      .mockResolvedValueOnce({ ok: true, value: { pending: true, credits: 0, saved: [] } })
      .mockResolvedValueOnce({
        ok: true,
        value: { pending: false, credits: 2, saved: [{ id: 8, text: "Works in sales" }] },
      });
    renderIntl(<RememberedLine memory={remembered({ pending: true })} messageId={41} />);
    expect(screen.getByText("Looking for something to remember…")).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2000);
    });
    expect(screen.getByText("Remembered: Works in sales")).toBeVisible();
    expect(screen.getByTestId("chat-memory-cost")).toHaveTextContent("Remembering cost 2 credits");
    expect(screen.queryByText("Looking for something to remember…")).toBeNull();
    expect(actions.answerMemoryAction).toHaveBeenCalledTimes(2);
  });
});
