"use client";

import { useState } from "react";
import { frontendConfig } from "../../../tenshi-web.config";
import { LanguageMenu, type LanguageLinks } from "./language-menu";
import { ThemeMenu } from "./theme-menu";
import type { ShellActions, ShellTheme } from "./types";

/** Language and theme for pages without a session (sign-in): cookies only, nothing goes to the backend. */
export function PublicControls({
  theme: initial,
  locale,
  locales,
  setPreference,
  languageLinks,
}: {
  theme: ShellTheme;
  locale: string;
  locales: readonly string[];
  setPreference: ShellActions["setPreference"];
  /** The address of the page in each language, where it has one (the landing). */
  languageLinks?: LanguageLinks;
}) {
  const [theme, setTheme] = useState(initial);
  return (
    <div className="flex items-center gap-2">
      {frontendConfig.LAYOUT.LANGUAGE_SWITCHER ? (
        <LanguageMenu
          locale={locale}
          locales={locales}
          setPreference={setPreference}
          links={languageLinks}
        />
      ) : null}
      {frontendConfig.THEME.USER_CAN_CHANGE ? (
        <ThemeMenu theme={theme} onChange={setTheme} setPreference={setPreference} />
      ) : null}
    </div>
  );
}
