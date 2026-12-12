import { frontendConfig } from "../../../tenshi-web.config";

/**
 * Where an extra of the bar lives (`LAYOUT.TOPBAR` of tenshi-frontend-config.json): `"bar"` in the top bar, `"elsewhere"` in its
 * other place (the search at the top of the menu, the theme and the language in the account menu), `"off"` nowhere (its switch,
 * `COMMAND_PALETTE`, `THEME.USER_CAN_CHANGE` or `LANGUAGE_SWITCHER`, is off). By default only the company, the credits, the
 * notifications and the account sit in the bar.
 */
export type Placement = "bar" | "elsewhere" | "off";

export function placementOf(extra: "search" | "theme" | "language"): Placement {
  const { LAYOUT, THEME } = frontendConfig;
  const on = {
    search: LAYOUT.COMMAND_PALETTE,
    theme: THEME.USER_CAN_CHANGE,
    language: LAYOUT.LANGUAGE_SWITCHER,
  }[extra];
  if (!on) return "off";
  const inBar = {
    search: LAYOUT.TOPBAR.SEARCH,
    theme: LAYOUT.TOPBAR.THEME,
    language: LAYOUT.TOPBAR.LANGUAGE,
  }[extra];
  return inBar ? "bar" : "elsewhere";
}
