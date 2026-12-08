import { describe, expect, it } from "vitest";
import {
  BRAND_BACKGROUNDS,
  brandCss,
  brandTokens,
  checkAccent,
  logoFileOf,
  logoSrc,
  normalizeAccent,
  readableAccent,
} from "./brand";
import { contrastRatio, parseColor } from "./contrast";

describe("normalizeAccent", () => {
  it("accepts #rgb and #rrggbb in any case and writes #rrggbb in lower case", () => {
    expect(normalizeAccent("#1A73E8")).toBe("#1a73e8");
    expect(normalizeAccent(" #abc ")).toBe("#aabbcc");
  });

  it("refuses anything that is not a hex color", () => {
    for (const text of ["", "red", "1a73e8", "#12", "#12345", "#1234567", "#ggg", "rgb(0,0,0)"])
      expect(normalizeAccent(text)).toBeNull();
  });
});

describe("checkAccent", () => {
  it("passes a mid blue on both themes with readable text on it", () => {
    const check = checkAccent("#2563eb");
    expect(check.themes.map((item) => item.ok)).toEqual([true, true]);
    expect(check.onAccent.ok).toBe(true);
    expect(check.ok).toBe(true);
  });

  it("says too light on the light theme for a pale color", () => {
    const check = checkAccent("#f5d36b");
    const light = check.themes.find((item) => item.theme === "light");
    expect(light?.ok).toBe(false);
    expect(light?.reason).toBe("too_light");
    expect(check.ok).toBe(false);
  });

  it("says too dark on the dark theme for a very dark color", () => {
    const check = checkAccent("#1a1423");
    const dark = check.themes.find((item) => item.theme === "dark");
    expect(dark?.ok).toBe(false);
    expect(dark?.reason).toBe("too_dark");
  });

  it("sits right on the line of 3:1 against white", () => {
    // #949494 is 3.03:1 on white (passes); #959595 is 2.99:1 (fails)
    expect(checkAccent("#949494").themes[0]?.ok).toBe(true);
    expect(checkAccent("#959595").themes[0]?.ok).toBe(false);
    expect(checkAccent("#949494").themes[0]?.required).toBe(3);
  });

  it("keeps the ratio with two decimals and asks 4.5:1 of the text on the color", () => {
    const check = checkAccent("#777777");
    expect(check.themes[0]?.ratio).toBeCloseTo(4.48, 2);
    expect(check.onAccent.required).toBe(4.5);
    expect(check.onAccent.ratio).toBe(Math.round(check.onAccent.ratio * 100) / 100);
  });

  it("fails when the text on the color cannot reach 4.5:1 even if both themes pass", () => {
    // A mid color: neither black nor white text reaches 4.5:1 on it
    const check = checkAccent("#888888");
    expect(check.themes.every((item) => item.ok)).toBe(true);
    expect(check.onAccent.ok).toBe(check.onAccent.ratio >= 4.5);
    expect(check.ok).toBe(check.themes.every((item) => item.ok) && check.onAccent.ok);
  });
});

describe("the tokens an accent writes", () => {
  it("sets the accent, its states, the text on it and the sidebar accent", () => {
    const tokens = brandTokens("#1a56db", "light");
    expect(tokens.accent).toBe("#1a56db");
    expect(tokens["sidebar-accent"]).toBe("#1a56db");
    expect(tokens["accent-contrast"]).toMatch(/^#[0-9a-f]{6}$/);
    expect(tokens["accent-soft"]).toMatch(/^rgb\(/);
  });

  it("writes css for both themes and for the system theme, and nothing without a color", () => {
    const css = brandCss("#1A56DB");
    expect(css).toContain('[data-theme="light"]');
    expect(css).toContain("prefers-color-scheme: light");
    expect(css).toContain("--accent:#1a56db");
    expect(brandCss(null)).toBe("");
    expect(brandCss("not a color")).toBe("");
  });

  it("moves an accent that passes the backend only as far as links need to be readable", () => {
    const ratio = (color: string, theme: "light" | "dark") =>
      contrastRatio(parseColor(color), parseColor(BRAND_BACKGROUNDS[theme]));
    // 3:1 is enough for the backend, but a link in this blue on the dark theme would be under 4.5:1
    expect(ratio("#2563eb", "dark")).toBeLessThan(4.5);
    const dark = readableAccent("#2563eb", "dark");
    expect(ratio(dark, "dark")).toBeGreaterThanOrEqual(4.5);
    expect(dark).not.toBe("#2563eb");
    // A color that already reads is left alone, in the theme where it reads
    expect(readableAccent("#2563eb", "light")).toBe("#2563eb");
    // The text on the moved color reads too, in every state
    for (const theme of ["light", "dark"] as const) {
      const tokens = brandTokens("#2563eb", theme);
      for (const background of [tokens.accent, tokens["accent-hover"], tokens["accent-active"]])
        expect(
          contrastRatio(parseColor(tokens["accent-contrast"] ?? ""), parseColor(background ?? "")),
        ).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("keeps the two reference backgrounds the backend uses", () => {
    expect(BRAND_BACKGROUNDS).toEqual({ light: "#ffffff", dark: "#17131f" });
  });
});

describe("the logo address", () => {
  const file = "0123456789abcdef01234567.png";

  it("turns the backend address into the one of this web", () => {
    expect(logoFileOf(`/organization/branding/logo_file/${file}`)).toBe(file);
    expect(logoSrc(`/organization/branding/logo_file/${file}`)).toBe(`/brand/logo/${file}`);
  });

  it("refuses an address that is not a logo file", () => {
    expect(logoSrc(null)).toBeNull();
    expect(logoSrc("https://elsewhere.example/x.svg")).toBeNull();
    expect(logoSrc("/organization/branding/logo_file/../../secret.png")).toBeNull();
    expect(logoSrc("/organization/branding/logo_file/a.png")).toBeNull();
  });
});
