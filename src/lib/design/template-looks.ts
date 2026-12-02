/**
 * The looks of the templates (specs/090-configuration-and-templates.md, section 3): one palette per theme, a radius and
 * whether the accent glows. Everything else is derived in `templates.ts`.
 */

export type TemplateName = "neon" | "halo" | "ink" | "custom";
export type Radius = "none" | "sm" | "md" | "lg" | "full";

/** The colors a template chooses. */
export interface Palette {
  bg: string;
  surface: string;
  "surface-2": string;
  border: string;
  text: string;
  "text-muted": string;
  accent: string;
  "accent-2": string;
  violet: string;
  success: string;
  warning: string;
  danger: string;
  info: string;
  focus?: string;
  /** Sidebar and drawer background; the text on it is derived. */
  sidebar: string;
}

export interface Look {
  dark: Palette;
  light: Palette;
  radius: Radius;
  /** Real glow around the accent (neon) or only a quiet ring. */
  glow: boolean;
}

const NEON: Look = {
  radius: "md",
  glow: true,
  dark: {
    bg: "#07090d",
    surface: "#0d1117",
    "surface-2": "#141b26",
    border: "#1f2836",
    text: "#e6edf5",
    "text-muted": "#8d9aad",
    accent: "#38bdf8",
    "accent-2": "#f472b6",
    violet: "#c4b5fd",
    success: "#34d399",
    warning: "#fbbf24",
    danger: "#f87171",
    info: "#60a5fa",
    sidebar: "#0d1117",
  },
  light: {
    bg: "#f5f7fb",
    surface: "#ffffff",
    "surface-2": "#eef2f7",
    border: "#dce3ec",
    text: "#0b1220",
    "text-muted": "#526075",
    accent: "#0369a1",
    "accent-2": "#be185d",
    violet: "#6d28d9",
    success: "#047857",
    warning: "#b45309",
    danger: "#b91c1c",
    info: "#1d4ed8",
    sidebar: "#ffffff",
  },
};

const HALO: Look = {
  radius: "sm",
  glow: false,
  dark: {
    bg: "#09090b",
    surface: "#111113",
    "surface-2": "#18181b",
    border: "#2a2a2e",
    text: "#fafafa",
    "text-muted": "#a1a1aa",
    accent: "#fafafa",
    "accent-2": "#38bdf8",
    violet: "#c4b5fd",
    success: "#34d399",
    warning: "#fbbf24",
    danger: "#f87171",
    info: "#60a5fa",
    focus: "#38bdf8",
    sidebar: "#111113",
  },
  light: {
    bg: "#fafafa",
    surface: "#ffffff",
    "surface-2": "#f4f4f5",
    border: "#e4e4e7",
    text: "#09090b",
    "text-muted": "#52525b",
    accent: "#111113",
    "accent-2": "#0369a1",
    violet: "#6d28d9",
    success: "#047857",
    warning: "#b45309",
    danger: "#b91c1c",
    info: "#1d4ed8",
    focus: "#0369a1",
    sidebar: "#ffffff",
  },
};

const INK: Look = {
  radius: "lg",
  glow: false,
  dark: {
    bg: "#0f0c14",
    surface: "#17131f",
    "surface-2": "#1f1a29",
    border: "#322a40",
    text: "#f3f0f7",
    "text-muted": "#a79fb8",
    accent: "#f472b6",
    "accent-2": "#c4b5fd",
    violet: "#c4b5fd",
    success: "#34d399",
    warning: "#fbbf24",
    danger: "#f87171",
    info: "#60a5fa",
    sidebar: "#0a0810",
  },
  light: {
    bg: "#f6f5f8",
    surface: "#ffffff",
    "surface-2": "#efedf3",
    border: "#e0dce8",
    text: "#17131f",
    "text-muted": "#5b5568",
    accent: "#be185d",
    "accent-2": "#6d28d9",
    violet: "#6d28d9",
    success: "#047857",
    warning: "#b45309",
    danger: "#b91c1c",
    info: "#1d4ed8",
    sidebar: "#1a1423",
  },
};

export const TEMPLATE_LOOKS: Readonly<Record<TemplateName, Look>> = {
  neon: NEON,
  halo: HALO,
  ink: INK,
  custom: NEON,
};

/** Radii of the four steps (`--radius-sm` to `--radius-xl`) for each radius word. */
export const RADIUS_PX: Readonly<Record<Radius, readonly [number, number, number, number]>> = {
  none: [0, 0, 0, 0],
  sm: [4, 6, 10, 14],
  md: [8, 10, 16, 24],
  lg: [12, 16, 24, 32],
  full: [999, 999, 28, 36],
};
