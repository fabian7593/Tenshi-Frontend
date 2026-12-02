import type { FrontendConfig } from "../frontend-config/schema";
import { contrastRatio, luminance, over, parseColor, type Rgba, type TokenSet } from "./contrast";
import { TEMPLATE_LOOKS, type Look, type Palette, type Radius } from "./template-looks";

/**
 * Templates (specs/090-configuration-and-templates.md, section 3): a template is a palette per theme plus a radius and a
 * few looks (`template-looks.ts`). Everything else (hover, pressed, soft fills, shadows, text on a color) is derived
 * here, so a creator who changes one color gets a whole consistent set. Pure module: it is used by the root layout, by
 * `config check` and by the contrast tests.
 */

export type ThemeName = "dark" | "light";

// ----- color math ------------------------------------------------------------------------------------------------

const toHex = (c: Rgba): string =>
  `#${[c.r, c.g, c.b]
    .map((v) =>
      Math.max(0, Math.min(255, Math.round(v)))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("")}`;

/** `amount` of `toward` mixed into `from` (0 to 1), in sRGB like CSS color-mix. */
export function mix(from: string, toward: string, amount: number): string {
  const a = parseColor(from);
  const b = parseColor(toward);
  const m = (x: number, y: number) => x * (1 - amount) + y * amount;
  return toHex({ r: m(a.r, b.r), g: m(a.g, b.g), b: m(a.b, b.b), a: 1 });
}

const alpha = (hex: string, value: number): string => {
  const c = parseColor(hex);
  return `rgb(${c.r} ${c.g} ${c.b} / ${value})`;
};

const BLACK = "#000000";
const WHITE = "#ffffff";

const worstRatio = (foreground: string, backgrounds: readonly string[]): number =>
  Math.min(
    ...backgrounds.map((bg) =>
      contrastRatio(parseColor(foreground), over(parseColor(bg), parseColor(WHITE))),
    ),
  );

/** Black or white, whichever gives the higher WCAG contrast to the weakest of the given backgrounds. */
export function pickOnColor(...backgrounds: readonly string[]): { color: string; ratio: number } {
  const black = worstRatio(BLACK, backgrounds);
  const white = worstRatio(WHITE, backgrounds);
  return black >= white ? { color: BLACK, ratio: black } : { color: WHITE, ratio: white };
}

/** Hover and pressed shades of an accent: lighter on dark themes, darker on light ones, flipped at the extremes. */
export function accentStates(accent: string, theme: ThemeName): { hover: string; active: string } {
  const light = luminance(parseColor(accent));
  const lighten = theme === "dark" ? light < 0.8 : light < 0.08;
  return lighten
    ? { hover: mix(accent, WHITE, 0.25), active: mix(accent, BLACK, 0.12) }
    : { hover: mix(accent, BLACK, 0.18), active: mix(accent, BLACK, 0.32) };
}

// ----- tokens ----------------------------------------------------------------------------------------------------

type Brand = FrontendConfig["BRAND"];
type Overrides = Brand["COLORS"]["DARK"];

const OVERRIDE_TO_PALETTE: Readonly<Record<string, keyof Palette>> = {
  ACCENT: "accent",
  ACCENT_2: "accent-2",
  BACKGROUND: "bg",
  SURFACE: "surface",
  TEXT: "text",
  MUTED: "text-muted",
  BORDER: "border",
  SIDEBAR: "sidebar",
};

function applyOverrides(palette: Palette, overrides: Overrides): Palette {
  const result: Palette = { ...palette };
  for (const [key, value] of Object.entries(overrides)) {
    const target = OVERRIDE_TO_PALETTE[key];
    if (target !== undefined && typeof value === "string") result[target] = value;
  }
  return result;
}

/** Text on the accent: the configured color, or black/white by contrast over the accent and its hover and pressed. */
export function resolveOnAccent(
  accent: string,
  theme: ThemeName,
  setting: string | undefined,
): { color: string; ratio: number; auto: boolean } {
  const states = accentStates(accent, theme);
  if (setting !== undefined && setting !== "auto") {
    const ratio = worstRatio(setting, [accent, states.hover, states.active]);
    return { color: setting.toLowerCase(), ratio, auto: false };
  }
  return { ...pickOnColor(accent, states.hover, states.active), auto: true };
}

/** Every token of one theme, derived from the palette. Same names as `src/styles/tokens.css`. */
export function deriveTokens(
  palette: Palette,
  theme: ThemeName,
  look: Pick<Look, "glow">,
  onAccent?: string,
): TokenSet {
  const states = accentStates(palette.accent, theme);
  const dark = theme === "dark";
  const dangerHover = mix(palette.danger, BLACK, 0.18);
  const ink = dark ? "0 0 0" : "11 18 32";
  const ring = `0 0 0 1px ${alpha(palette.accent, dark ? 0.5 : 0.25)}`;
  const onSidebar = pickOnColor(palette.sidebar).color === WHITE;
  return {
    bg: palette.bg,
    surface: palette.surface,
    "surface-2": palette["surface-2"],
    border: palette.border,
    text: palette.text,
    "text-muted": palette["text-muted"],
    accent: palette.accent,
    "accent-contrast": resolveOnAccent(palette.accent, theme, onAccent).color,
    "accent-hover": states.hover,
    "accent-active": states.active,
    "surface-hover": mix(palette.surface, palette.text, dark ? 0.1 : 0.08),
    "danger-hover": dangerHover,
    "accent-2": palette["accent-2"],
    violet: palette.violet,
    success: palette.success,
    warning: palette.warning,
    danger: palette.danger,
    "danger-contrast": pickOnColor(palette.danger, dangerHover).color,
    info: palette.info,
    focus: palette.focus ?? palette.accent,
    "accent-soft": alpha(palette.accent, dark ? 0.12 : 0.08),
    "accent-2-soft": alpha(palette["accent-2"], dark ? 0.14 : 0.08),
    "violet-soft": alpha(palette.violet, dark ? 0.14 : 0.08),
    glow: look.glow ? `${ring}, 0 0 22px ${alpha(palette.accent, dark ? 0.25 : 0.14)}` : ring,
    "shadow-sm": `0 1px 2px rgb(${ink} / ${dark ? 0.4 : 0.08})`,
    shadow: `0 6px 18px rgb(${ink} / ${dark ? 0.45 : 0.1})`,
    "shadow-lg": `0 18px 48px rgb(${ink} / ${dark ? 0.55 : 0.16})`,
    "head-shadow": `0 1px 0 ${palette.border}, 0 ${dark ? 18 : 12}px ${dark ? 40 : 28}px ${
      look.glow && dark ? alpha(palette.accent, 0.08) : `rgb(${ink} / 0.06)`
    }`,
    overlay: dark ? "rgb(2 4 8 / 0.7)" : "rgb(11 18 32 / 0.45)",
    sidebar: palette.sidebar,
    "sidebar-text": onSidebar ? "#f1f5f9" : "#0b1220",
    "sidebar-muted": onSidebar ? "#a3b0c2" : "#526075",
    // Placeholder: `resolveTheme` swaps in the dark accent when a light theme has a dark sidebar
    "sidebar-accent": palette.accent,
    "logo-line": palette.accent,
    "logo-glow": alpha(palette.accent, dark ? 0.95 : 0.55),
    "logo-halo": alpha(palette.accent, dark ? 0.35 : 0.18),
  };
}

export interface ResolvedTheme {
  dark: TokenSet;
  light: TokenSet;
  radius: Radius;
  density: "compact" | "comfortable";
  /** True when the result is exactly the CSS in `tokens.css` (neon without overrides): nothing to inject. */
  isBaseline: boolean;
}

/** The tokens of the configured template with the overrides applied, for both themes. */
export function resolveTheme(brand: Brand): ResolvedTheme {
  const look = TEMPLATE_LOOKS[brand.TEMPLATE];
  const { DARK, LIGHT } = brand.COLORS;
  const dark = deriveTokens(applyOverrides(look.dark, DARK), "dark", look, DARK.ON_ACCENT);
  const light = deriveTokens(applyOverrides(look.light, LIGHT), "light", look, LIGHT.ON_ACCENT);
  // The brand panel of the auth pages is dark in both themes: it follows the dark accent
  const panel = {
    "brand-accent": dark.accent as string,
    "brand-logo-line": dark["logo-line"] as string,
    "brand-logo-glow": dark["logo-glow"] as string,
    "brand-logo-halo": dark["logo-halo"] as string,
  };
  // A dark sidebar inside the light theme needs the accent that reads on dark
  if (pickOnColor(light.sidebar as string).color === WHITE) {
    light["sidebar-accent"] = dark.accent as string;
  }
  Object.assign(dark, panel);
  Object.assign(light, panel);
  const radius = brand.RADIUS ?? look.radius;
  const density = brand.DENSITY ?? "comfortable";
  const isBaseline =
    brand.TEMPLATE === "neon" &&
    radius === "md" &&
    density === "comfortable" &&
    Object.keys(DARK).length === 0 &&
    Object.keys(LIGHT).length === 0 &&
    brand.FONTS.DISPLAY === "unbounded";
  return { dark, light, radius, density, isBaseline };
}

export { TEMPLATE_LOOKS, RADIUS_PX } from "./template-looks";
export type { Radius, TemplateName } from "./template-looks";
