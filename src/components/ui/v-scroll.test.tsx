// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VScroll } from "./v-scroll";

/** A list `hidden` pixels taller than its box, scrolled to the top. */
function listTallerBy(hidden: number) {
  vi.spyOn(HTMLElement.prototype, "clientHeight", "get").mockReturnValue(600);
  vi.spyOn(HTMLElement.prototype, "scrollHeight", "get").mockReturnValue(600 + hidden);
  render(
    <VScroll label="Menu">
      <p>entries</p>
    </VScroll>,
  );
  return screen.getByRole("group", { name: "Menu" });
}

describe("VScroll", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("fades only the pixels that are hidden when the list is a little too long", () => {
    const list = listTallerBy(6);
    expect(list.style.maskImage).toContain("calc(100% - 6px)");
  });

  it("fades the whole edge when much is hidden, and tells that it scrolls", () => {
    const list = listTallerBy(300);
    expect(list.style.maskImage).toContain("calc(100% - 28px)");
    expect(list).toHaveAttribute("tabindex", "0");
  });
});
