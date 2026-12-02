/** WCAG 2.x contrast helpers and a reader of `src/styles/tokens.css` (the tests keep the palette at AA). */

export interface Rgba {
  r: number;
  g: number;
  b: number;
  a: number;
}

/** Reads `#rgb`, `#rrggbb`, `rgb(r g b / a)` and `rgba(r, g, b, a)`. */
export function parseColor(text: string): Rgba {
  const value = text.trim().toLowerCase();
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(value)?.[1];
  if (hex !== undefined) {
    const full =
      hex.length === 3
        ? Array.from(hex)
            .map((c) => c + c)
            .join("")
        : hex;
    return {
      r: parseInt(full.slice(0, 2), 16),
      g: parseInt(full.slice(2, 4), 16),
      b: parseInt(full.slice(4, 6), 16),
      a: 1,
    };
  }
  const fn = /^rgba?\(\s*([^)]+)\)$/.exec(value)?.[1];
  if (fn !== undefined) {
    const parts = fn
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    const [r, g, b, a = 1] = parts;
    if (r !== undefined && g !== undefined && b !== undefined && parts.every(Number.isFinite)) {
      return { r, g, b, a };
    }
  }
  throw new Error(`Not a color: ${text}`);
}

/** The color `top` painted over the opaque color `below`. */
export function over(top: Rgba, below: Rgba): Rgba {
  const mix = (a: number, b: number) => Math.round(a * top.a + b * (1 - top.a));
  return { r: mix(top.r, below.r), g: mix(top.g, below.g), b: mix(top.b, below.b), a: 1 };
}

const channel = (value: number): number => {
  const unit = value / 255;
  return unit <= 0.03928 ? unit / 12.92 : ((unit + 0.055) / 1.055) ** 2.4;
};

export function luminance(color: Rgba): number {
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

/** Contrast ratio of two opaque colors (1 to 21). */
export function contrastRatio(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (light + 0.05) / (dark + 0.05);
}

export type TokenSet = Record<string, string>;

export interface ThemeTokens {
  dark: TokenSet;
  light: TokenSet;
  /** Light tokens inside `@media (prefers-color-scheme: light)` for "system"; must equal `light`. */
  systemLight: TokenSet;
}

function declarations(block: string): TokenSet {
  const result: TokenSet = {};
  for (const match of block.matchAll(/--([a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const [, name, value] = match;
    if (name !== undefined && value !== undefined) result[name] = value.trim();
  }
  return result;
}

/** Body of the first rule whose selector is exactly `selector` (braces balanced, one level). */
function ruleBody(css: string, selector: string): string {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`Selector not found: ${selector}`);
  const open = css.indexOf("{", start);
  const close = css.indexOf("}", open);
  return css.slice(open + 1, close);
}

export function readThemes(css: string): ThemeTokens {
  const media = css.slice(css.indexOf("@media (prefers-color-scheme: light)"));
  const dark = declarations(ruleBody(css, ":root"));
  // A theme overrides the dark base, like the cascade does
  return {
    dark,
    light: { ...dark, ...declarations(ruleBody(css, ':root[data-theme="light"]')) },
    systemLight: { ...dark, ...declarations(ruleBody(media, ":root:not([data-theme])")) },
  };
}

/** A token as an opaque color, painting translucent ones over `base`. */
export function resolve(tokens: TokenSet, name: string, base: string = "bg"): Rgba {
  const raw = tokens[name];
  if (raw === undefined) throw new Error(`Unknown token: ${name}`);
  const color = parseColor(raw);
  return color.a < 1 ? over(color, resolve(tokens, base)) : color;
}

export interface Pair {
  /** Token of the text or control. */
  foreground: string;
  /** Token of the background. */
  background: string;
  /** Token painted under a translucent background (default `surface`). */
  under?: string;
  /** Minimum ratio: 4.5 for text, 3 for controls and focus rings. */
  min: number;
}

/** Every pair of text and background (and every control edge) that the components use. */
export const PAIRS: readonly Pair[] = [
  ...["bg", "surface", "surface-2"].flatMap((background) => [
    { foreground: "text", background, min: 4.5 },
    { foreground: "text-muted", background, min: 4.5 },
    { foreground: "accent", background, min: 4.5 },
  ]),
  { foreground: "accent-2", background: "surface", min: 4.5 },
  { foreground: "accent-2", background: "bg", min: 4.5 },
  { foreground: "violet", background: "surface", min: 4.5 },
  { foreground: "success", background: "surface", min: 4.5 },
  { foreground: "warning", background: "surface", min: 4.5 },
  { foreground: "danger", background: "surface", min: 4.5 },
  { foreground: "danger", background: "bg", min: 4.5 },
  { foreground: "info", background: "surface", min: 4.5 },
  { foreground: "accent-contrast", background: "accent", min: 4.5 },
  { foreground: "danger-contrast", background: "danger", min: 4.5 },
  // Interaction states (specs/040-design-system.md, section 8)
  { foreground: "accent-contrast", background: "accent-hover", min: 4.5 },
  { foreground: "accent-contrast", background: "accent-active", min: 4.5 },
  { foreground: "danger-contrast", background: "danger-hover", min: 4.5 },
  { foreground: "text", background: "surface-hover", min: 4.5 },
  { foreground: "text-muted", background: "surface-hover", min: 4.5 },
  { foreground: "accent", background: "surface-hover", min: 4.5 },
  { foreground: "accent", background: "accent-soft", under: "surface", min: 4.5 },
  { foreground: "text", background: "accent-soft", under: "surface", min: 4.5 },
  { foreground: "accent-2", background: "accent-2-soft", under: "surface", min: 4.5 },
  { foreground: "violet", background: "violet-soft", under: "surface", min: 4.5 },
  { foreground: "focus", background: "bg", min: 3 },
  { foreground: "focus", background: "surface", min: 3 },
  { foreground: "border", background: "surface", min: 1.1 },
  { foreground: "sidebar-text", background: "sidebar", min: 4.5 },
  { foreground: "sidebar-muted", background: "sidebar", min: 4.5 },
  { foreground: "sidebar-accent", background: "sidebar", min: 4.5 },
  { foreground: "brand-text", background: "brand-bg", min: 4.5 },
  { foreground: "brand-muted", background: "brand-bg", min: 4.5 },
  { foreground: "brand-faint", background: "brand-bg", min: 4.5 },
  { foreground: "brand-accent", background: "brand-bg", min: 4.5 },
];

export interface ContrastFailure {
  theme: string;
  pair: string;
  ratio: number;
  min: number;
}

/** Pairs below their minimum ratio in one theme (empty when the palette is AA). */
export function checkTheme(theme: string, tokens: TokenSet): ContrastFailure[] {
  const failures: ContrastFailure[] = [];
  for (const pair of PAIRS) {
    const background = resolve(tokens, pair.background, pair.under ?? "surface");
    const foreground = resolve(tokens, pair.foreground, pair.background);
    const ratio = contrastRatio(over(foreground, background), background);
    if (ratio < pair.min) {
      failures.push({
        theme,
        pair: `${pair.foreground} on ${pair.background}`,
        ratio: Math.round(ratio * 100) / 100,
        min: pair.min,
      });
    }
  }
  return failures;
}
