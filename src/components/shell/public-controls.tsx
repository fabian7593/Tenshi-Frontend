"use client";

import { useState } from "react";
import { frontendConfig } from "../../../tenshi-web.config";
import { LanguageMenu } from "./language-menu";
import { ThemeMenu } from "./theme-menu";
import type { ShellActions, ShellTheme } from "./types";

/** Language and theme for pages without a session (sign-in): cookies only, nothing goes to the backend. */
export function PublicControls({
  theme: initial,
  locale,
  locales,
  setPreference,
}: {
  theme: ShellTheme;
  locale: string;
  locales: readonly string[];
  setPreference: ShellActions["setPreference"];
}) {
  const [theme, setTheme] = useState(initial);
  return (
    <div className="flex items-center gap-2">
      {frontendConfig.LAYOUT.LANGUAGE_SWITCHER ? (
        <LanguageMenu locale={locale} locales={locales} setPreference={setPreference} />
      ) : null}
      {frontendConfig.THEME.USER_CAN_CHANGE ? (
        <ThemeMenu theme={theme} onChange={setTheme} setPreference={setPreference} />
      ) : null}
    </div>
  );
}
