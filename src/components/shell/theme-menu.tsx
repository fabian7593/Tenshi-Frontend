"use client";

import { Laptop, Moon, Sun } from "lucide-react";
import { useTranslations } from "next-intl";
import { createContext, useContext, useTransition } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
  IconButton,
  toast,
} from "@/components/ui";
import type { ShellActions, ShellTheme } from "./types";

const icons = { light: Sun, dark: Moon, system: Laptop } as const;

/** Applies a theme to the page at once: no attribute = follow the operating system. */
export function applyTheme(theme: ShellTheme, root: HTMLElement = document.documentElement): void {
  if (theme === "system") root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", theme);
}

export const THEMES = ["system", "light", "dark"] as const;
export const themeIcons = icons;

/** The theme of the shell, for the account menu (AppShell provides it). */
export const ShellThemeContext = createContext<{
  theme: ShellTheme;
  setTheme: (theme: ShellTheme) => void;
} | null>(null);
export const useShellTheme = () => useContext(ShellThemeContext);

/** Chooses a theme: the page changes at once, and the choice is saved for the next visit. */
export function useThemeChoice(
  onChange: (theme: ShellTheme) => void,
  setPreference: ShellActions["setPreference"],
) {
  const t = useTranslations("shell");
  const [, startTransition] = useTransition();
  return (value: string) => {
    const next = value as ShellTheme;
    applyTheme(next);
    onChange(next);
    startTransition(async () => {
      const saved = await setPreference({ theme: next });
      if (!saved.ok) toast({ title: t("preferenceNotSaved"), tone: "danger" });
    });
  };
}

/** Theme menu (system, light, dark). It changes the page without a reload and saves the choice. */
export function ThemeMenu({
  theme,
  onChange,
  setPreference,
  variant = "default",
}: {
  theme: ShellTheme;
  onChange: (theme: ShellTheme) => void;
  setPreference: ShellActions["setPreference"];
  variant?: "default" | "filled";
}) {
  const t = useTranslations("shell");
  const Icon = icons[theme];
  const choose = useThemeChoice(onChange, setPreference);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <IconButton label={t("theme")} variant={variant} tooltip={false}>
          <Icon aria-hidden="true" />
        </IconButton>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="min-w-44">
        <DropdownMenuRadioGroup value={theme} onValueChange={choose}>
          {THEMES.map((value) => (
            <DropdownMenuRadioItem key={value} value={value}>
              {t(`themes.${value}`)}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
