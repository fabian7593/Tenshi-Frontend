// @vitest-environment jsdom
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { BoardPeriod, ReportPeriod } from "../rules";
import { PeriodFields } from "./period-fields";

const drawn = (period: ReportPeriod | null, onChange = vi.fn()) => {
  const value: BoardPeriod | null = period === null ? null : { period, from: null, to: null };
  renderIntl(<PeriodFields label="Period" value={value} each onChange={onChange} />);
  return onChange;
};
const many = () => screen.getByRole("textbox", { name: "How many" });

describe("the period of a chart", () => {
  it("any number of days, weeks, months or years is written, not chosen", () => {
    const onChange = drawn("last_45_days");
    expect(screen.getByRole("combobox", { name: "Period" }).textContent).toBe("The last…");
    expect(screen.getByRole("combobox", { name: "Of what" }).textContent).toBe("Days");
    fireEvent.change(many(), { target: { value: "90" } });
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.blur(many());
    expect(onChange).toHaveBeenCalledExactlyOnceWith({
      period: "last_90_days",
      from: null,
      to: null,
    });
  });

  it("leaving the number as it was, or empty, asks nothing again", () => {
    const onChange = drawn("last_45_days");
    fireEvent.blur(many());
    fireEvent.change(many(), { target: { value: "" } });
    fireEvent.blur(many());
    expect(onChange).not.toHaveBeenCalled();
  });

  it("never goes over the most of its unit", () => {
    const onChange = drawn("last_3_years");
    fireEvent.change(many(), { target: { value: "500" } });
    fireEvent.blur(many());
    expect(onChange).toHaveBeenCalledWith({ period: "last_20_years", from: null, to: null });
  });

  it("the common ones stay one click away, without more fields", () => {
    drawn("last_30_days");
    expect(screen.getByRole("combobox", { name: "Period" }).textContent).toBe("Last 30 days");
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
