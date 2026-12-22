// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../../test/render";
import { CreditsLeft, shareLeft } from "./credits-left";

describe("how much AI is left", () => {
  it("never says 100 % when some were spent, nor 0 % while some are left", () => {
    expect(shareLeft(1999, 2000)).toBe(0.99);
    expect(shareLeft(1, 2000)).toBe(0.01);
    expect(shareLeft(2000, 2000)).toBe(1);
    expect(shareLeft(0, 2000)).toBe(0);
    expect(shareLeft(500, 2000)).toBe(0.25);
    expect(shareLeft(29, 100)).toBe(0.29);
    expect(shareLeft(47, 50)).toBe(0.94);
    expect(shareLeft(5, null)).toBeNull();
  });

  it("says the credits and the percent under the chat", () => {
    renderIntl(<CreditsLeft available={1999} total={2000} />);
    expect(screen.getByTestId("chat-available")).toHaveTextContent("99%");
  });
});
