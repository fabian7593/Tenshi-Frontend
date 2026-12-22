// @vitest-environment jsdom
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { RadioGroup } from "./radio-group";

describe("RadioGroup", () => {
  it("gives the finger a target of 24 px around each 20 px circle (WCAG 2.5.8), counted inside its border", () => {
    render(
      <RadioGroup
        label="Sources"
        value="on"
        onValueChange={vi.fn()}
        orientation="horizontal"
        options={[
          { value: "on", label: "On" },
          { value: "off", label: "Off" },
        ]}
      />,
    );
    for (const name of ["On", "Off"]) {
      expect(screen.getByRole("radio", { name })).toHaveClass(
        "size-5",
        "relative",
        "after:absolute",
        "after:-inset-[3px]",
      );
    }
  });
});
