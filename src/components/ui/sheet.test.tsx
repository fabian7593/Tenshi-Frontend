// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { Sheet } from "./sheet";

describe("Sheet", () => {
  it("is a sheet at the bottom on a phone and a window in the middle on a computer", () => {
    renderIntl(
      <Sheet open onOpenChange={vi.fn()} side="bottom" title="No credits left">
        <p>Buy credits</p>
      </Sheet>,
    );
    const sheet = screen.getByRole("dialog", { name: "No credits left" });
    // A phone: the whole width, at the bottom
    expect(sheet).toHaveClass("inset-x-0", "bottom-0", "rounded-t-xl");
    // From 768 px: centered, as wide as a dialog
    expect(sheet).toHaveClass("md:top-1/2", "md:start-1/2", "md:max-w-md", "md:-translate-y-1/2");
  });
});
