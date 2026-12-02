import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  checkTheme,
  contrastRatio,
  luminance,
  over,
  parseColor,
  readThemes,
  resolve,
} from "./contrast";

const css = readFileSync("src/styles/tokens.css", "utf8");
const themes = readThemes(css);

describe("color helpers", () => {
  it("reads hex and rgb colors", () => {
    expect(parseColor("#fff")).toEqual({ r: 255, g: 255, b: 255, a: 1 });
    expect(parseColor("#07090D")).toEqual({ r: 7, g: 9, b: 13, a: 1 });
    expect(parseColor("rgb(56 189 248 / 0.12)")).toEqual({ r: 56, g: 189, b: 248, a: 0.12 });
    expect(parseColor("rgba(1, 2, 3, 0.5)")).toEqual({ r: 1, g: 2, b: 3, a: 0.5 });
    expect(parseColor("rgb(1 2 3)").a).toBe(1);
    expect(() => parseColor("nope")).toThrow("Not a color");
    expect(() => parseColor("rgb(a b c)")).toThrow("Not a color");
  });

  it("computes the WCAG ratio (21 for black on white, 1 for the same color)", () => {
    const white = parseColor("#fff");
    const black = parseColor("#000");
    expect(contrastRatio(white, black)).toBeCloseTo(21, 5);
    expect(contrastRatio(white, white)).toBe(1);
    expect(luminance(white)).toBeCloseTo(1, 5);
  });

  it("paints a translucent color over an opaque one", () => {
    expect(over({ r: 255, g: 0, b: 0, a: 0.5 }, parseColor("#000"))).toEqual({
      r: 128,
      g: 0,
      b: 0,
      a: 1,
    });
  });

  it("resolves tokens and rejects unknown names", () => {
    expect(resolve(themes.dark, "bg")).toEqual(parseColor("#07090d"));
    expect(resolve(themes.dark, "accent-soft", "surface").a).toBe(1);
    expect(() => resolve(themes.dark, "missing")).toThrow("Unknown token");
  });

  it("fails to find a selector that does not exist", () => {
    expect(() => readThemes("body { }")).toThrow("Selector not found");
  });
});

describe("palette (specs/040-design-system.md, section 2)", () => {
  it("passes WCAG AA for every pair of text and background in dark and light", () => {
    expect(checkTheme("dark", themes.dark)).toEqual([]);
    expect(checkTheme("light", themes.light)).toEqual([]);
  });

  it("reports a pair that is too weak", () => {
    const weak = { ...themes.dark, "text-muted": "#10151c" };
    expect(checkTheme("weak", weak).some((f) => f.pair.startsWith("text-muted"))).toBe(true);
  });

  it("keeps the spec colors", () => {
    expect(themes.dark).toMatchObject({
      bg: "#07090d",
      surface: "#0d1117",
      "surface-2": "#141b26",
      border: "#1f2836",
      text: "#e6edf5",
      "text-muted": "#8d9aad",
      accent: "#38bdf8",
      "accent-contrast": "#04121c",
      "accent-2": "#f472b6",
      violet: "#c4b5fd",
      success: "#34d399",
      warning: "#fbbf24",
      danger: "#f87171",
    });
    expect(themes.light).toMatchObject({
      bg: "#f5f7fb",
      surface: "#ffffff",
      "surface-2": "#eef2f7",
      border: "#dce3ec",
      text: "#0b1220",
      "text-muted": "#526075",
      accent: "#0369a1",
      "accent-contrast": "#ffffff",
      "accent-2": "#be185d",
      violet: "#6d28d9",
      success: "#047857",
      warning: "#b45309",
      danger: "#b91c1c",
    });
  });

  it("gives the same palette to a system that prefers light and to the light theme", () => {
    expect(themes.systemLight).toEqual(themes.light);
  });
});
