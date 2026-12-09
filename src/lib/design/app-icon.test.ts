import { describe, expect, it } from "vitest";
import { defaultConfig } from "../frontend-config/schema";
import { APP_ICON_DEFAULTS, DIAMOND_LINES, appIconSpec } from "./app-icon";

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
