import type { FrontendConfig } from "../frontend-config/schema";
import { RADIUS_PX } from "./template-looks";
import { resolveTheme } from "./templates";

const block = (
  selector: string,
  tokens: Readonly<Record<string, string>>,
  scheme?: string,
): string =>
  `${selector}{${[
    ...(scheme === undefined ? [] : [`color-scheme:${scheme}`]),
    ...Object.entries(tokens).map(([name, value]) => `--${name}:${value}`),
  ].join(";")}}`;

/**
 * The CSS the root layout injects (with the nonce of the CSP). The selectors are one step more specific than the ones in
 * `tokens.css`, so they win whatever the order of the style sheets. Empty when the template is the baseline.
 */
export function themeCss(brand: FrontendConfig["BRAND"]): string {
  const theme = resolveTheme(brand);
  if (theme.isBaseline) return "";
  const { dark, light } = theme;
  const sizes = RADIUS_PX[theme.radius];
  const shape = {
    "radius-sm": `${sizes[0]}px`,
    "radius-md": `${sizes[1]}px`,
    "radius-lg": `${sizes[2]}px`,
    "radius-xl": `${sizes[3]}px`,
    ...(brand.FONTS.DISPLAY === "inter" ? { "font-unbounded": "var(--font-inter)" } : {}),
  };
  return [
    block(":root:root", shape),
    block(':root:root:not([data-theme="light"])', dark, "dark"),
    block(':root:root[data-theme="light"]', light, "light"),
    `@media (prefers-color-scheme: light){${block(":root:root:not([data-theme])", light, "light")}}`,
  ].join("\n");
}
