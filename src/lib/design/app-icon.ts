import type { FrontendConfig } from "../frontend-config/schema";
import { ACCENT_MIN_CONTRAST, normalizeAccent, readableAccent } from "./brand";
import { pickOnColor, resolveTheme } from "./templates";

/**
 * The icons of the app: the one for the home screen of a phone (`/apple-icon`, 180 x 180, drawn by
 * `src/app/apple-icon/route.tsx` from the brand of `tenshi-frontend-config.json`) and the ones of the browser tab
 * (`/brand/icon`: the app's, or the one of the company at its own domain). Pure module.
 */

/** The lines of the Tenshi diamond, traced from the original artwork (the mark of the app and of its icons). */
export const DIAMOND_LINES = [
  "M24.2 7.2H93",
  "M98.5 7.2h8.3",
  "M24.2 7.2 5.5 35.2",
  "M106.8 7.2l16.4 28",
  "M5.5 35.2h28.8",
  "M43.2 35.2h58.1",
  "M107.2 35.2h16",
  "M24.2 7.2l19 28L64.5 7.2 84 35.2l22.8-28",
  "M5.5 35.2l41.3 54.8",
  "M51.3 96.6l11.9 16.9",
  "M123.2 35.2l-60 78.3",
  "M43.2 35.2l20 78.3",
  "M84 35.2l-4.3 16.8",
  "M78.3 59.2l-15.1 54.3",
] as const;

export const DIAMOND_VIEW = { x: 2, y: 4, width: 124.5, height: 113 } as const;

/** The size of the icon in pixels: the one iPhone and iPad ask for. */
export const APP_ICON_SIZE = 180;

/** The colors of the icon when the brand sets none: the always-dark background and the sky-blue diamond. */
export const APP_ICON_DEFAULTS = {
  background: "#05070a",
  line: "#38bdf8",
  glow: "#3b82f6",
} as const;

const IMAGE_TYPES: Readonly<Record<string, string>> = {
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".svg": "image/svg+xml",
};

export type AppIconSpec =
  | { kind: "diamond"; background: string; line: string; glow: string }
  /** The logo of the brand (a file of `/public`), on the background of the brand. */
  | { kind: "image"; background: string; path: string; mime: string };

/**
 * The icon of the browser tab (an SVG): the Tenshi diamond on the always-dark brand background, so it reads on light and
 * dark tabs.
 */
export function diamondTabIcon(): string {
  const { background, line, glow } = APP_ICON_DEFAULTS;
  const path = `<path d="${DIAMOND_LINES.join("")}"/>`;
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">`,
    `<defs><filter id="glow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.4"/></filter></defs>`,
    `<rect width="128" height="128" rx="28" fill="${background}"/>`,
    `<g transform="translate(13.9 16.9) scale(0.78)" fill="none" stroke-linecap="round" stroke-linejoin="round">`,
    `<g stroke="${glow}" stroke-width="13" opacity="0.55" filter="url(#glow)">${path}</g>`,
    `<g stroke="${line}" stroke-width="8.5">${path}</g></g></svg>`,
  ].join("");
}

const ESCAPES: Readonly<Record<string, string>> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};

/**
 * The color of the tile for a company without one: the accent of the template. The tile is a single picture for the light
 * and the dark places (the panel of the sign-in page, the menu, the tab of the browser), so it starts from the accent that
 * reads on white and gets lighter, only as far as needed, until it stands out on the dark ones too.
 */
const templateTile = (brand: FrontendConfig["BRAND"]): string =>
  readableAccent(resolveTheme(brand).light.accent as string, "dark", ACCENT_MIN_CONTRAST);

/**
 * The icon of the tab at the own domain of a company that has no logo: the first letter of its name on its color, or on the
 * one of the template. The name is text of the company, so it is escaped, and a color that is not one is not used.
 */
export function initialTabIcon(
  name: string,
  accent: string | null,
  brand: FrontendConfig["BRAND"],
): string {
  const background = (accent === null ? null : normalizeAccent(accent)) ?? templateTile(brand);
  const first = Array.from(name.trim())[0]?.toLocaleUpperCase() ?? "";
  const letter = first.replace(/[&<>"']/g, (char) => ESCAPES[char] ?? "");
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128">`,
    `<rect width="128" height="128" rx="28" fill="${background}"/>`,
    `<text x="64" y="64" dy="0.36em" text-anchor="middle" font-family="system-ui, sans-serif" font-size="76" font-weight="700" fill="${pickOnColor(background).color}">${letter}</text></svg>`,
  ].join("");
}

/** What the icon shows: the diamond with the colors of the brand, or its own logo when it has one. */
export function appIconSpec(brand: FrontendConfig["BRAND"]): AppIconSpec {
  const dark = brand.COLORS.DARK;
  const background = dark.BACKGROUND ?? APP_ICON_DEFAULTS.background;
  if (brand.LOGO !== "diamond") {
    const extension = /\.[A-Za-z0-9]+$/.exec(brand.LOGO)?.[0].toLowerCase() ?? "";
    const mime = IMAGE_TYPES[extension];
    // A path with `..` never leaves `/public`, and the schema of the configuration does not allow it either
    if (mime !== undefined && !brand.LOGO.includes("..")) {
      return { kind: "image", background, path: brand.LOGO, mime };
    }
  }
  return {
    kind: "diamond",
    background,
    line: dark.ACCENT ?? APP_ICON_DEFAULTS.line,
    glow: dark.ACCENT_2 ?? APP_ICON_DEFAULTS.glow,
  };
}
