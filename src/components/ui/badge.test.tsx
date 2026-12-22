// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { contrastRatio, over, parseColor, readThemes, type Rgba } from "@/lib/design";
import { Badge } from "./badge";

const themes = readThemes(readFileSync("src/styles/tokens.css", "utf8"));
const mix = (a: Rgba, b: Rgba, share: number): Rgba => ({
  r: a.r * (1 - share) + b.r * share,
  g: a.g * (1 - share) + b.g * share,
  b: a.b * (1 - share) + b.b * share,
  a: 1,
});

describe("Badge", () => {
  it("a green badge reads well on the grey of a card, in light and dark (WCAG AA)", () => {
    render(<Badge tone="success">Paid</Badge>);
    expect(screen.getByText("Paid").className).toContain(
      "text-[color-mix(in_srgb,var(--success)_85%,var(--text))]",
    );
    for (const tokens of [themes.light, themes.dark]) {
      const success = parseColor(tokens.success ?? "");
      const below = over({ ...success, a: 0.08 }, parseColor(tokens["surface-2"] ?? ""));
      const text = mix(success, parseColor(tokens.text ?? ""), 0.15);
      expect(contrastRatio(text, below)).toBeGreaterThanOrEqual(4.5);
    }
  });
});
