// @vitest-environment jsdom
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ChatMemorySettings } from "../memory-rules";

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
        memory={{
          active: true,
          saved: [{ id: 5, text: "Prefers Spanish" }],
          refused: null,
          pending: false,
          credits: 0,
        }}
        messageId={40}
      />,
    );
    expect(screen.getByText("Remembered: Prefers Spanish")).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(await screen.findByText("Forgotten: Prefers Spanish")).toBeVisible();
    expect(actions.deleteMemoryAction).toHaveBeenCalledWith(5);
  });

  it("says why it did not keep what was asked, with the way to the memory when it is full", () => {
    renderIntl(
      <RememberedLine
        memory={{ active: true, saved: [], refused: "full", pending: false, credits: 0 }}
        messageId={40}
      />,
    );
    expect(screen.getByTestId("chat-memory-refused")).toHaveTextContent(
      "Not remembered. The memory is full: delete something first.",
    );
    expect(screen.getByRole("link", { name: "See what the AI remembers" })).toHaveAttribute(
      "href",
      "/account/memory",
    );
  });

  it("in the automatic mode asks until the answer was looked at, then says what it kept and cost", async () => {
    vi.useFakeTimers();
    actions.answerMemoryAction
      .mockResolvedValueOnce({ ok: true, value: { pending: true, credits: 0, saved: [] } })
      .mockResolvedValueOnce({
        ok: true,
        value: { pending: false, credits: 2, saved: [{ id: 8, text: "Works in sales" }] },
      });
    renderIntl(
      <RememberedLine
        memory={{ active: true, saved: [], refused: null, pending: true, credits: 0 }}
        messageId={41}
      />,
    );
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
