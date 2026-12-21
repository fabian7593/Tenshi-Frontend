// @vitest-environment jsdom
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { Field } from "./field";
import { InfoTip } from "./info-tip";
import { Input } from "./input";

describe("InfoTip", () => {
  it("gives the finger a target of 24 px around a small drawing (WCAG 2.5.8)", () => {
    render(<InfoTip label="More about Code" help="Unique key." />);
    // 20 px of button and 2 px more on each side, drawn by an empty layer that only catches the tap
    expect(screen.getByRole("button", { name: "More about Code" })).toHaveClass(
      "size-5",
      "relative",
      "after:absolute",
      "after:-inset-0.5",
    );
  });

  it("opens on tap with the help and the example, closes with Esc", async () => {
    render(
      <InfoTip
        label="More about Code"
        help="Unique key."
        example="WELCOME"
        exampleLabel="Example"
      />,
    );
    const button = screen.getByRole("button", { name: "More about Code" });
    expect(screen.queryByRole("note")).toBeNull();
    await userEvent.click(button);
    expect(screen.getByRole("note")).toHaveTextContent("Unique key.");
    expect(screen.getByRole("note")).toHaveTextContent("Example: WELCOME");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("opens on keyboard focus and hover, closes when focus leaves and on an outside tap", async () => {
    render(
      <div>
        <InfoTip label="More about A" help="Help A" />
        <button type="button">other</button>
      </div>,
    );
    await userEvent.tab();
    expect(screen.getByRole("note")).toHaveTextContent("Help A");
    expect(screen.getByRole("note")).not.toHaveTextContent("Example");
    await userEvent.tab();
    expect(screen.queryByRole("note")).toBeNull();
    await userEvent.hover(screen.getByRole("button", { name: "More about A" }));
    expect(screen.getByRole("note")).toBeInTheDocument();
    await userEvent.unhover(screen.getByRole("button", { name: "More about A" }));
    await waitFor(() => {
      expect(screen.queryByRole("note")).toBeNull();
    });
    await userEvent.click(screen.getByRole("button", { name: "More about A" }));
    await userEvent.click(screen.getByRole("button", { name: "other" }));
    expect(screen.queryByRole("note")).toBeNull();
  });

  it("Field shows it next to the label only when it has help", () => {
    const { rerender } = render(
      <Field label="Code" help="Unique key." helpLabel="More about Code">
        {(c) => <Input {...c} />}
      </Field>,
    );
    expect(screen.getByRole("button", { name: "More about Code" })).toBeInTheDocument();
    rerender(<Field label="Code">{(c) => <Input {...c} />}</Field>);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
