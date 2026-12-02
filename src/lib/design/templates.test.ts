import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { defaultConfig, type FrontendConfig } from "../frontend-config/schema";
import { checkTheme, parseColor, readThemes } from "./contrast";
import {
  accentStates,
  mix,
  pickOnColor,
  resolveOnAccent,
  resolveTheme,
  TEMPLATE_LOOKS,
} from "./templates";
import { themeCss } from "./theme-css";

const base = readThemes(readFileSync("src/styles/tokens.css", "utf8"));

function brand(patch: Partial<FrontendConfig["BRAND"]> = {}): FrontendConfig["BRAND"] {
  return { ...defaultConfig().BRAND, ...patch };
}

describe("templates keep WCAG AA in both themes", () => {
  for (const template of ["neon", "halo", "ink", "custom"] as const) {
    it(`${template}: every pair of text and background passes`, () => {
      const theme = resolveTheme(brand({ TEMPLATE: template }));
      // The auth brand panel keeps its own dark values from tokens.css
      expect(checkTheme(`${template} dark`, { ...base.dark, ...theme.dark })).toEqual([]);
      expect(checkTheme(`${template} light`, { ...base.light, ...theme.light })).toEqual([]);
    });
  }

  it("an accent chosen by the creator is still readable (auto text on the accent)", () => {
    for (const accent of ["#facc15", "#1e3a8a", "#22c55e", "#ffffff", "#000000"]) {
      const theme = resolveTheme(
        brand({ COLORS: { DARK: { ACCENT: accent }, LIGHT: { ACCENT: accent } } }),
      );
      const failures = [
        ...checkTheme("dark", { ...base.dark, ...theme.dark }),
        ...checkTheme("light", { ...base.light, ...theme.light }),
      ].filter((failure) => failure.pair.startsWith("accent-contrast"));
      expect(failures, accent).toEqual([]);
    }
  });
});

describe("text on the accent", () => {
  it("picks black on a light color and white on a dark one", () => {
    expect(pickOnColor("#facc15").color).toBe("#000000");
    expect(pickOnColor("#1e3a8a").color).toBe("#ffffff");
    expect(pickOnColor("#facc15").ratio).toBeGreaterThan(10);
  });

  it("uses a forced color and reports its ratio", () => {
    const forced = resolveOnAccent("#38bdf8", "dark", "#ffffff");
    expect(forced.auto).toBe(false);
    expect(forced.ratio).toBeLessThan(4.5);
    expect(resolveOnAccent("#38bdf8", "dark", "auto").auto).toBe(true);
    expect(resolveOnAccent("#38bdf8", "dark", undefined).auto).toBe(true);
  });
});

describe("derived shades", () => {
  it("mixes colors like color-mix", () => {
    expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
  });

  it("lightens on dark themes and darkens on light ones, flipping at the extremes", () => {
    const lum = (hex: string) => parseColor(hex).r;
    expect(lum(accentStates("#38bdf8", "dark").hover)).toBeGreaterThan(lum("#38bdf8"));
    expect(lum(accentStates("#0369a1", "light").hover)).toBeLessThan(lum("#0369a1"));
    expect(lum(accentStates("#ffffff", "dark").hover)).toBeLessThan(255);
    expect(lum(accentStates("#000000", "light").hover)).toBeGreaterThan(0);
  });
});

describe("what the layout injects", () => {
  it("nothing for neon without overrides", () => {
    expect(themeCss(brand())).toBe("");
    expect(resolveTheme(brand()).isBaseline).toBe(true);
  });

  it("neon tokens equal the approved ones in tokens.css", () => {
    const theme = resolveTheme(brand());
    for (const name of ["bg", "surface", "border", "text", "accent", "accent-2", "danger"]) {
      expect(theme.dark[name], name).toBe(base.dark[name]);
      expect(theme.light[name], name).toBe(base.light[name]);
    }
  });

  it("halo and ink produce rules for dark, light and system-light with higher specificity", () => {
    for (const template of ["halo", "ink"] as const) {
      const css = themeCss(brand({ TEMPLATE: template }));
      expect(css).toContain(':root:root:not([data-theme="light"]){color-scheme:dark');
      expect(css).toContain(':root:root[data-theme="light"]{color-scheme:light');
      expect(css).toContain("@media (prefers-color-scheme: light){:root:root:not([data-theme])");
      expect(css).toContain(`--accent:${TEMPLATE_LOOKS[template].dark.accent}`);
      expect(css).not.toContain("<");
    }
  });

  it("applies radius, font and overrides", () => {
    const css = themeCss(
      brand({
        RADIUS: "none",
        FONTS: { SANS: "inter", DISPLAY: "inter" },
        COLORS: { DARK: { ACCENT: "#22c55e" }, LIGHT: {} },
      }),
    );
    expect(css).toContain("--radius-md:0px");
    expect(css).toContain("--font-unbounded:var(--font-inter)");
    expect(css).toContain("--accent:#22c55e");
  });

  it("the radius of the template is the default and BRAND.RADIUS wins", () => {
    expect(resolveTheme(brand({ TEMPLATE: "ink" })).radius).toBe("lg");
    expect(resolveTheme(brand({ TEMPLATE: "ink", RADIUS: "sm" })).radius).toBe("sm");
    expect(resolveTheme(brand({ DENSITY: "compact" })).density).toBe("compact");
  });
});
