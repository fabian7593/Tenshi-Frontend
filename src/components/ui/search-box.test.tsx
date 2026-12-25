// @vitest-environment jsdom
import { act, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SearchBox } from "./data-table-parts";

const type = (text: string) => {
  fireEvent.change(screen.getByRole("searchbox"), { target: { value: text } });
};
const wait = (milliseconds: number) => {
  act(() => {
    vi.advanceTimersByTime(milliseconds);
  });
};

describe("SearchBox", () => {
  const onSearch = vi.fn();
  const box = (value: string) => (
    <SearchBox value={value} placeholder="Search" onSearch={onSearch} />
  );
  beforeEach(() => {
    vi.useFakeTimers();
    onSearch.mockClear();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  // The strict mode of React (only in `next dev`) runs every effect twice when the page loads
  it.each([
    ["the published app", false],
    ["development", true],
  ])("searches nothing when the page loads, in %s", (_, strict) => {
    const loaded = (value: string) => (strict ? <StrictMode>{box(value)}</StrictMode> : box(value));
    const { unmount } = render(loaded(""));
    wait(2000);
    unmount();
    // Also when the address already brings a word
    render(loaded("ana"));
    wait(2000);
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("searches once after a change, when the person stops typing", () => {
    render(<StrictMode>{box("")}</StrictMode>);
    type("a");
    wait(100);
    type("ana ");
    wait(349);
    expect(onSearch).not.toHaveBeenCalled();
    wait(2000);
    expect(onSearch.mock.calls).toEqual([["ana"]]);
  });

  it("searches nothing when what was typed is undone at once", () => {
    render(box("ana"));
    type("anab");
    wait(200);
    type("ana");
    wait(2000);
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("empties the search even when it is cleared before the answer arrives", () => {
    render(box(""));
    type("ana");
    wait(350);
    // The address does not say "ana" yet
    type("");
    wait(350);
    expect(onSearch.mock.calls).toEqual([["ana"], [""]]);
  });

  it("searches the same word again after the address changed by itself (the Back button)", () => {
    const { rerender } = render(box(""));
    type("ana");
    wait(350);
    rerender(box("ana"));
    rerender(box(""));
    type("an");
    wait(100);
    type("ana");
    wait(350);
    expect(onSearch.mock.calls).toEqual([["ana"], ["ana"]]);
  });
});
