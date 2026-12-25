// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { Field } from "./field";
import { Input } from "./input";
import { Sheet } from "./sheet";

/** A panel opened by state, as every panel of the app: Radix knows nothing of the button that opened it. */
function Contacts() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        onClick={() => {
          setOpen(true);
        }}
      >
        Maria Rojas
      </button>
      <Sheet open={open} onOpenChange={setOpen} title="Maria Rojas">
        <Field label="Notes">{(control) => <Input {...control} />}</Field>
      </Sheet>
    </>
  );
}

describe("Sheet", () => {
  it("gives the focus back to what opened it", async () => {
    renderIntl(<Contacts />);
    await userEvent.click(screen.getByRole("button", { name: "Maria Rojas" }));
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Notes" })).toHaveFocus();
    });
    await userEvent.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
    // A moment later too: Radix moves the focus after the panel is gone
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(screen.getByRole("button", { name: "Maria Rojas" })).toHaveFocus();
  });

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

  it("gives the focus to the first field, not to the (i) of its label", async () => {
    renderIntl(
      <Sheet open onOpenChange={vi.fn()} title="Maria Rojas">
        <a href="mailto:maria@bakery.example">Write an email</a>
        <Field label="Notes" help="Only your team sees them." helpLabel="About Notes">
          {(control) => <Input {...control} defaultValue="Call on Thursday" />}
        </Field>
      </Sheet>,
    );
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Notes" })).toHaveFocus();
    });
    // The note of the (i) did not open by itself
    expect(screen.getByRole("button", { name: "About Notes" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
  });

  it("with no field, gives the focus to its first button", async () => {
    renderIntl(
      <Sheet open onOpenChange={vi.fn()} title="No credits left">
        <button type="button">Buy credits</button>
      </Sheet>,
    );
    await waitFor(() => {
      expect(screen.getByRole("button", { name: "Buy credits" })).toHaveFocus();
    });
  });
});
