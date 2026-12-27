import type { FrontendConfig } from "@/lib/frontend-config/schema";
import { frontendConfig } from "../../../tenshi-web.config";

export type Theme = "light" | "dark" | "system";

const isTheme = (value: string | undefined): value is Theme =>
  value === "light" || value === "dark" || value === "system";

/**
 * The theme to show, and to mark as chosen in the menus: the one the person saved in this browser or, without one, the one of
 * the app (`THEME.MODE`). Where people may not change it, the one of the app is for everybody.
 */
export function shownTheme(
  saved: string | undefined,
  settings: FrontendConfig["THEME"] = frontendConfig.THEME,
): Theme {
  return settings.USER_CAN_CHANGE && isTheme(saved) ? saved : settings.MODE;
}

/**
 * The same for a signed-in person, whose account keeps a theme too. The backend says "system" for who chose it and also for who
 * never chose one, so "system" alone does not hide the theme of the app.
 */
export function shownThemeOf(
  saved: string | undefined,
  account: Theme,
  settings: FrontendConfig["THEME"] = frontendConfig.THEME,
): Theme {
  return shownTheme(saved ?? (account === "system" ? undefined : account), settings);
}
