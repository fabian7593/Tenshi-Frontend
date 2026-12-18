// @vitest-environment jsdom
import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { MESSAGE_MAX } from "./chat-rules";

const { path } = vi.hoisted(() => ({ path: { now: "/ai/chat" } }));
vi.mock("next/navigation", () => ({ usePathname: () => path.now }));

import { Composer } from "./components/composer";
import { offerQuestion } from "./offered-question";

const box = () => screen.getByTestId<HTMLTextAreaElement>("chat-input");
const onSend = vi.fn();
const composer = () => <Composer busy={false} disabled={false} draft={null} onSend={onSend} />;

beforeEach(() => {
  path.now = "/ai/chat";
  onSend.mockReset();
});

describe("a question written in Ctrl+K", () => {
  it("waits in the box of the new conversation, with the focus, and is not sent by itself", async () => {
    offerQuestion("How much do we charge for shipping?");
    const { unmount } = renderIntl(composer());
    expect(box().value).toBe("How much do we charge for shipping?");
    await waitFor(() => {
      expect(box()).toHaveFocus();
    });
    expect(onSend).not.toHaveBeenCalled();
    // Once: the next new conversation starts empty
    unmount();
    renderIntl(composer());
    expect(box().value).toBe("");
  });

  it("is written too when the chat is already open", () => {
    renderIntl(composer());
    act(() => {
      offerQuestion("And to Cartago?");
    });
    expect(box().value).toBe("And to Cartago?");
  });

  it("does not enter a conversation about something else: it waits for the new one", () => {
    path.now = "/ai/chat/7d0b6a1e-3f0e-4c42-9a59-0d5c3c1f2b11";
    const open = renderIntl(composer());
    act(() => {
      offerQuestion("Something else");
    });
    expect(box().value).toBe("");
    open.unmount();
    path.now = "/ai/chat";
    renderIntl(composer());
    expect(box().value).toBe("Something else");
  });

  it("never goes over the length of a message", () => {
    offerQuestion("a".repeat(MESSAGE_MAX + 50));
    renderIntl(composer());
    expect(box().value).toHaveLength(MESSAGE_MAX);
  });
});
