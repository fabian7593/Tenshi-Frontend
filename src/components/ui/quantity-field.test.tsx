// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { QuantityField } from "./quantity-field";

function Host({
  start = 3,
  min = 1,
  max = 10,
  onChange,
}: {
  start?: number;
  min?: number;
  max?: number;
  onChange?: (value: number) => void;
}) {
  const [value, setValue] = useState(start);
  return (
    <QuantityField
      label="People"
      lessLabel="One person less"
      moreLabel="One person more"
      locale="en"
      value={value}
      min={min}
      max={max}
      onValueChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}
const field = () => screen.getByRole("spinbutton", { name: "People" });
const less = () => screen.getByRole("button", { name: "One person less" });
const more = () => screen.getByRole("button", { name: "One person more" });

describe("QuantityField", () => {
  it("goes one up and one down, and says the number to a screen reader", async () => {
    render(<Host />);
    await userEvent.click(more());
    expect(field()).toHaveValue("4");
    expect(field()).toHaveAttribute("aria-valuenow", "4");
    await userEvent.click(less());
    await userEvent.click(less());
    expect(field()).toHaveValue("2");
  });

  it("stops at each end and keeps the focus on the button", async () => {
    const onChange = vi.fn();
    render(<Host start={2} min={2} max={3} onChange={onChange} />);
    expect(less()).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(less());
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.click(more());
    expect(more()).toHaveAttribute("aria-disabled", "true");
    expect(more()).toHaveFocus();
    await userEvent.click(more());
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it("takes a typed number, and puts one out of range inside when the field is left", async () => {
    render(<Host min={3} />);
    await userEvent.clear(field());
    await userEvent.type(field(), "7");
    expect(field()).toHaveAttribute("aria-valuenow", "7");
    await userEvent.clear(field());
    await userEvent.type(field(), "1");
    await userEvent.tab();
    expect(field()).toHaveValue("3");
    await userEvent.clear(field());
    await userEvent.type(field(), "99");
    await userEvent.tab();
    expect(field()).toHaveValue("10");
  });

  it("reads the digits of a Japanese keyboard and keeps the number when there is none", async () => {
    render(<Host />);
    await userEvent.clear(field());
    await userEvent.type(field(), "５");
    await userEvent.tab();
    expect(field()).toHaveValue("5");
    await userEvent.clear(field());
    await userEvent.tab();
    expect(field()).toHaveValue("5");
  });

  it("moves with the arrows of the keyboard", async () => {
    render(<Host />);
    await userEvent.click(field());
    await userEvent.keyboard("{ArrowUp}{ArrowUp}{ArrowDown}");
    expect(field()).toHaveValue("4");
  });
});
