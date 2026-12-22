// @vitest-environment jsdom
import { renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useStickToBottom } from "./use-stick-to-bottom";

/** A ResizeObserver that reports once as soon as it starts to observe, as the browsers do. */
class ReportsAtOnce {
  constructor(private readonly report: () => void) {}
  observe() {
    this.report();
  }
  disconnect() {}
}

describe("useStickToBottom", () => {
  const scrollTo = vi.fn();
  beforeEach(() => {
    vi.stubGlobal("ResizeObserver", ReportsAtOnce);
    vi.stubGlobal("scrollTo", scrollTo);
    scrollTo.mockClear();
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  const content = { current: document.createElement("div") };

  it("follows the end of a conversation that has messages", () => {
    renderHook(() => useStickToBottom(content, false));
    expect(scrollTo).toHaveBeenCalled();
  });

  it("leaves a new conversation at its top, so that the top bar and the title stay in sight on a phone", () => {
    const { result } = renderHook(() => useStickToBottom(content, true));
    result.current.follow();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("follows the end again as soon as the first message comes", () => {
    const { result, rerender } = renderHook(({ empty }) => useStickToBottom(content, empty), {
      initialProps: { empty: true },
    });
    expect(scrollTo).not.toHaveBeenCalled();
    rerender({ empty: false });
    result.current.follow();
    expect(scrollTo).toHaveBeenCalled();
  });
});
