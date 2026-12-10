import { describe, expect, it } from "vitest";
import { defaultConfig } from "../frontend-config/schema";
import {
  APP_ICON_DEFAULTS,
  DIAMOND_LINES,
  appIconSpec,
  diamondTabIcon,
  initialTabIcon,
} from "./app-icon";
import { contrastRatio, parseColor } from "./contrast";

const brand = (patch: Record<string, unknown> = {}, dark: Record<string, string> = {}) => {
  const base = defaultConfig().BRAND;
  return {
    ...base,
    ...patch,
    COLORS: { ...base.COLORS, DARK: { ...base.COLORS.DARK, ...dark } },
  };
};

describe("appIconSpec", () => {
  it("draws the diamond with the default colors when the brand sets none", () => {
    expect(appIconSpec(brand())).toEqual({ kind: "diamond", ...APP_ICON_DEFAULTS });
  });

  it("takes the accent colors and the background of the dark theme of the brand", () => {
    expect(
      appIconSpec(brand({}, { ACCENT: "#ff3366", ACCENT_2: "#9933ff", BACKGROUND: "#101010" })),
    ).toEqual({ kind: "diamond", background: "#101010", line: "#ff3366", glow: "#9933ff" });
  });

  it("uses the own logo of the brand when it is a picture of /public", () => {
    expect(appIconSpec(brand({ LOGO: "/brand/mark.png" }))).toEqual({
      kind: "image",
      background: APP_ICON_DEFAULTS.background,
      path: "/brand/mark.png",
      mime: "image/png",
    });
    expect(appIconSpec(brand({ LOGO: "/logo.SVG" }))).toMatchObject({ mime: "image/svg+xml" });
    expect(appIconSpec(brand({ LOGO: "/a.jpeg" }))).toMatchObject({ mime: "image/jpeg" });
  });

  it("falls back to the diamond for a file that is not a picture or leaves /public", () => {
    expect(appIconSpec(brand({ LOGO: "/brand/readme.txt" })).kind).toBe("diamond");
    expect(appIconSpec(brand({ LOGO: "/brand/no-extension" })).kind).toBe("diamond");
    expect(appIconSpec(brand({ LOGO: "/../secret.png" })).kind).toBe("diamond");
  });

  it("has the lines of the diamond", () => {
    expect(DIAMOND_LINES.length).toBe(14);
  });
});

describe("the icons of the browser tab", () => {
  it("draws the diamond of the app", () => {
    const svg = diamondTabIcon();
    expect(svg).toContain(APP_ICON_DEFAULTS.background);
    expect(svg.match(/<path /g)).toHaveLength(2);
  });

  const initial = (name: string, accent: string | null) => initialTabIcon(name, accent, brand());

  it("draws the first letter of a company on its color, with a letter that reads", () => {
    expect(initial(" nube taller", "#FFD400")).toMatch(/fill="#ffd400".*fill="#000000">N</);
    expect(initial("天使", "#1d4ed8")).toMatch(/fill="#1d4ed8".*fill="#ffffff">天</);
    expect(initial("😀 fun", null)).toContain(">😀<");
  });

  it("never lets the name or the color of a company write into the picture", () => {
    expect(initial("<script>", '"/><script>alert(1)</script>')).not.toContain("script");
    expect(initial("<b", null)).toContain(">&lt;<");
    expect(initial("&b", null)).toContain(">&amp;<");
    expect(initial("   ", "red")).toBe(initial("   ", null));
  });

  it.each([
    ["neon", {}],
    ["halo", {}],
    ["ink", {}],
    ["custom", { ACCENT: "#000000" }],
  ])(
    "without a color, the tile of %s is seen on light and on dark, and its letter reads",
    (TEMPLATE, LIGHT) => {
      const base = brand({ TEMPLATE });
      const svg = initialTabIcon("Initech", null, {
        ...base,
        COLORS: { ...base.COLORS, LIGHT: { ...base.COLORS.LIGHT, ...LIGHT } },
      });
      const [tile, letter] = [...svg.matchAll(/fill="(#[0-9a-f]{6})"/g)].map((match) =>
        parseColor(match[1] ?? ""),
      );
      if (tile === undefined || letter === undefined) throw new Error("no colors in the picture");
      for (const place of ["#ffffff", "#17131f", APP_ICON_DEFAULTS.background])
        expect(contrastRatio(tile, parseColor(place)), place).toBeGreaterThanOrEqual(3);
      expect(contrastRatio(letter, tile)).toBeGreaterThanOrEqual(4.5);
    },
  );
});
