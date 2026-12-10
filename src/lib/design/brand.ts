import { contrastRatio, parseColor } from "./contrast";
import { mix, pickOnColor, type ThemeName } from "./templates";
import type { TokenSet } from "./contrast";

/**
 * The accent color of a company (specs/110, section 6). The rule is the one of the backend, WCAG 2.x: the accent must
 * reach 3:1 against the background of each theme (non-text, level AA) and the text on it (black or white, the higher
 * contrast, like `ON_ACCENT: auto`) must reach 4.5:1. The web calculates it to warn while the person chooses, but the
 * backend decides: its `400 low_contrast` is the last word. Pure module.
 */

/** The reference backgrounds of the two themes (the same the backend uses). */
export const BRAND_BACKGROUNDS = { light: "#ffffff", dark: "#17131f" } as const;
export const ACCENT_MIN_CONTRAST = 3;
export const ON_ACCENT_MIN_CONTRAST = 4.5;

/** `#rgb` or `#rrggbb` in any case as `#rrggbb` in lower case; `null` when it is not a hex color. */
export function normalizeAccent(text: string): string | null {
  const match = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text.trim());
  if (match === null) return null;
  const hex = (match[1] ?? "").toLowerCase();
  const full =
    hex.length === 3
      ? Array.from(hex)
          .map((char) => char + char)
          .join("")
      : hex;
  return `#${full}`;
}

const round2 = (value: number): number => Math.round(value * 100) / 100;

export interface ThemeCheck {
  theme: ThemeName;
  ratio: number;
  required: number;
  ok: boolean;
  /** Why it fails: too light for a light background, too dark for a dark one; `null` when it passes. */
  reason: "too_light" | "too_dark" | null;
}

export interface AccentCheck {
  accent: string;
  themes: readonly ThemeCheck[];
  onAccent: { color: string; ratio: number; required: number; ok: boolean };
  ok: boolean;
}

/** The contrast of an accent (`#rrggbb`) on both themes and of the text on it. */
export function checkAccent(accent: string): AccentCheck {
  const color = parseColor(accent);
  const themes = (["light", "dark"] as const).map((theme): ThemeCheck => {
    const ratio = contrastRatio(color, parseColor(BRAND_BACKGROUNDS[theme]));
    const ok = ratio >= ACCENT_MIN_CONTRAST;
    return {
      theme,
      ratio: round2(ratio),
      required: ACCENT_MIN_CONTRAST,
      ok,
      reason: ok ? null : theme === "light" ? "too_light" : "too_dark",
    };
  });
  const onAccent = pickOnColor(accent);
  return {
    accent,
    themes,
    onAccent: {
      color: onAccent.color,
      ratio: round2(onAccent.ratio),
      required: ON_ACCENT_MIN_CONTRAST,
      ok: onAccent.ratio >= ON_ACCENT_MIN_CONTRAST,
    },
    ok: themes.every((item) => item.ok) && onAccent.ratio >= ON_ACCENT_MIN_CONTRAST,
  };
}

const alpha = (hex: string, value: number): string => {
  const c = parseColor(hex);
  return `rgb(${c.r} ${c.g} ${c.b} / ${value})`;
};

/**
 * The accent as the theme wears it. The backend only asks 3:1 (a color drawn as a button, an icon or a border), but the
 * app also writes links and labels in the accent, and text needs 4.5:1. So a color that passes the backend is moved, only
 * as far as needed, toward the text color of the theme (lighter on the dark theme, darker on the light one) until the text
 * reads. A color that already reads is not touched. Text on the moved color reads too (the same pair, turned around).
 * `required`: less is enough for something that is not text (`ACCENT_MIN_CONTRAST`).
 */
export function readableAccent(
  accent: string,
  theme: ThemeName,
  required: number = ON_ACCENT_MIN_CONTRAST,
): string {
  const background = parseColor(BRAND_BACKGROUNDS[theme]);
  const toward = theme === "dark" ? "#ffffff" : "#000000";
  let color = accent;
  for (
    let step = 1;
    step <= 20 && contrastRatio(parseColor(color), background) < required;
    step += 1
  )
    color = mix(accent, toward, step * 0.05);
  return color;
}

/** The tokens an accent changes in one theme: the accent, its states, the text on it, the soft fill, focus and glow. */
export function brandTokens(base: string, theme: ThemeName): TokenSet {
  const dark = theme === "dark";
  const accent = readableAccent(base, theme);
  // The text on the accent is black or white, whichever reads better on the accent itself (the backend's `on_accent`);
  // the pressed shades move away from it, so the text keeps its contrast in every state
  const on = pickOnColor(accent).color;
  const states =
    on === "#ffffff"
      ? { hover: mix(accent, "#000000", 0.18), active: mix(accent, "#000000", 0.32) }
      : { hover: mix(accent, "#ffffff", 0.2), active: mix(accent, "#ffffff", 0.35) };
  return {
    accent,
    "accent-contrast": on,
    "accent-hover": states.hover,
    "accent-active": states.active,
    "accent-soft": alpha(accent, dark ? 0.12 : 0.08),
    focus: accent,
    "sidebar-accent": accent,
    glow: `0 0 0 1px ${alpha(accent, dark ? 0.5 : 0.25)}`,
  };
}

const block = (selector: string, tokens: TokenSet): string =>
  `${selector}{${Object.entries(tokens)
    .map(([name, value]) => `--${name}:${value}`)
    .join(";")}}`;

/**
 * The CSS the shell injects (with the nonce of the CSP) to wear the accent of the company, for both themes and for
 * "system". The selectors are one step more specific than the template's, so they win. Empty without an accent.
 */
export function brandCss(accent: string | null): string {
  const normal = accent === null ? null : normalizeAccent(accent);
  if (normal === null) return "";
  const dark = brandTokens(normal, "dark");
  const light = brandTokens(normal, "light");
  return [
    block(':root:root:root:not([data-theme="light"])', dark),
    block(':root:root:root[data-theme="light"]', light),
    `@media (prefers-color-scheme: light){${block(':root:root:root:not([data-theme]):not([data-theme="dark"])', light)}}`,
  ].join("\n");
}

/** Where the web serves the logo of a company (it asks the backend for it, so the CSP keeps `img-src 'self'`). */
export const LOGO_ROUTE = "/brand/logo";

/** A file name of a logo as the backend makes it: random letters and digits and the extension of the image. */
export const LOGO_FILE = /^[A-Za-z0-9_-]{8,80}\.(?:png|jpe?g|webp)$/;

/** The file name at the end of the logo address the backend gives (`/organization/branding/logo_file/<file>`). */
export function logoFileOf(url: string | null | undefined): string | null {
  if (url === null || url === undefined) return null;
  const file = url.split("?")[0]?.split("/").pop() ?? "";
  return LOGO_FILE.test(file) ? file : null;
}

/** The address of the logo in this web, or `null` when there is none (or it is not a file name we know). */
export function logoSrc(url: string | null | undefined): string | null {
  const file = logoFileOf(url);
  return file === null ? null : `${LOGO_ROUTE}/${file}`;
}
