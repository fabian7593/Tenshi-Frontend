// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../../test/render";
import { BarRows, MonthBars } from "./chart-parts";

const months = ["Jan", "Feb", "Mar"].map((label, index) => ({
  key: `2026-0${String(index + 1)}`,
  label,
  aria: `${label} 2026. New: ${String(index + 2)}. Ended: 1. Revenue: $${String(index + 10)}.00`,
  tip: {
    title: `${label} 2026`,
    lines: [`New: ${String(index + 2)}`, "Ended: 1", `Revenue: $${String(index + 10)}.00`],
  },
  created: index + 2,
  ended: 1,
}));

describe("the months chart", () => {
  it("names each month with its values for a screen reader", () => {
    renderIntl(<MonthBars alt="Bar chart" months={months} />);
    expect(screen.getByRole("group", { name: "Bar chart" })).toBeInTheDocument();
    expect(screen.getByRole("img", { name: /Feb 2026. New: 3/ })).toBeInTheDocument();
  });

  it("shows the exact values with the mouse, and hides them when it leaves", async () => {
    const { user } = renderIntl(<MonthBars alt="Bar chart" months={months} />);
    expect(screen.queryByTestId("chart-tip")).toBeNull();
    await user.hover(screen.getByRole("img", { name: /Mar 2026/ }));
    const tip = screen.getByTestId("chart-tip");
    expect(tip).toHaveTextContent("Mar 2026");
    expect(tip).toHaveTextContent("New: 4");
    expect(tip).toHaveTextContent("Revenue: $12.00");
    await user.unhover(screen.getByRole("img", { name: /Mar 2026/ }));
    expect(screen.queryByTestId("chart-tip")).toBeNull();
  });

  it("opens with the keyboard focus, moves with the arrows and closes with Esc", async () => {
    const { user } = renderIntl(<MonthBars alt="Bar chart" months={months} />);
    await user.tab();
    expect(screen.getByRole("img", { name: /Jan 2026/ })).toHaveFocus();
    expect(screen.getByTestId("chart-tip")).toHaveTextContent("Jan 2026");
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("img", { name: /Feb 2026/ })).toHaveFocus();
    expect(screen.getByTestId("chart-tip")).toHaveTextContent("Feb 2026");
    await user.keyboard("{End}");
    expect(screen.getByTestId("chart-tip")).toHaveTextContent("Mar 2026");
    await user.keyboard("{Escape}");
    expect(screen.queryByTestId("chart-tip")).toBeNull();
  });

  it("opens with a tap", async () => {
    const { user } = renderIntl(<MonthBars alt="Bar chart" months={months} />);
    await user.click(screen.getByRole("img", { name: /Feb 2026/ }));
    expect(screen.getByTestId("chart-tip")).toHaveTextContent("Feb 2026");
  });
});

describe("the bar rows", () => {
  const rows = [
    {
      key: "a",
      label: "Pro",
      value: 5,
      valueText: "5",
      aria: "Pro. Subscribers: 5. MRR: $50.00",
      tip: { title: "Pro", lines: ["Subscribers: 5", "MRR: $50.00"] },
    },
    {
      key: "b",
      label: "Free",
      value: 0,
      valueText: "0",
      aria: "Free. Subscribers: 0",
      tip: { title: "Free", lines: ["Subscribers: 0"] },
    },
  ];

  it("shows the exact values on focus and moves with Up and Down", async () => {
    const { user } = renderIntl(<BarRows rows={rows} tone="bg-accent" labelWidth="9rem" />);
    await user.tab();
    expect(screen.getByTestId("chart-tip")).toHaveTextContent("MRR: $50.00");
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("img", { name: /Free/ })).toHaveFocus();
    expect(screen.getByTestId("chart-tip")).toHaveTextContent("Subscribers: 0");
    await user.keyboard("{ArrowUp}");
    expect(screen.getByRole("img", { name: /Pro/ })).toHaveFocus();
  });
});
