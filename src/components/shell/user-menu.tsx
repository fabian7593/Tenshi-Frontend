"use client";

import { Languages, LogOut, LogOutIcon, UserRound } from "lucide-react";
import Link from "@/components/ui/link";
import { useTranslations } from "next-intl";
import { useState, useTransition } from "react";
import {
  Avatar,
  ConfirmDialog,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
  IconButton,
} from "@/components/ui";
import { languageName } from "@/lib/i18n/languages";
import { useLanguageChoice } from "./language-menu";
import { placementOf } from "./placement";
import { RoleLine } from "./role-note";
import { THEMES, themeIcons, useShellTheme, useThemeChoice } from "./theme-menu";
import type { ShellActions, ShellUser } from "./types";

/**
 * Menu of the person: account, the theme and the language when they are not in the top bar (`LAYOUT.TOPBAR`), sign out, and
 * sign out everywhere (which asks first).
 */
export function UserMenu({
  user,
  actions,
  locale,
  locales,
}: {
  user: ShellUser;
  actions: Pick<ShellActions, "signOut" | "signOutEverywhere" | "setPreference">;
  locale: string;
  locales: readonly string[];
}) {
  const t = useTranslations("shell");
  const [confirming, setConfirming] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <IconButton
            label={t("userMenu", { name: user.name })}
            tooltip={false}
            data-testid="user-menu"
            className="rounded-full"
          >
            <Avatar name={user.name} />
          </IconButton>
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-64">
          <DropdownMenuLabel className="flex flex-col gap-0.5 normal-case tracking-normal">
            <span className="text-sm font-semibold text-text">{user.name}</span>
            <span className="break-all text-[13px] font-normal text-muted">{user.email}</span>
            {user.role == null ? null : <RoleLine role={user.role} />}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link href="/account" className="text-text no-underline hover:text-text">
              <UserRound aria-hidden="true" />
              {t("account")}
            </Link>
          </DropdownMenuItem>
          <PreferenceItems actions={actions} locale={locale} locales={locales} />
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={() => {
              startTransition(() => actions.signOut());
            }}
          >
            <LogOut aria-hidden="true" />
            {t("signOut")}
          </DropdownMenuItem>
          <DropdownMenuItem
            danger
            onSelect={() => {
              setConfirming(true);
            }}
          >
            <LogOutIcon aria-hidden="true" />
            {t("signOutEverywhere")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("signOutEverywhereTitle")}
        description={t("signOutEverywhereBody")}
        confirmLabel={t("signOutEverywhere")}
        cancelLabel={t("cancel")}
        pending={pending}
        onConfirm={() => {
          startTransition(() => actions.signOutEverywhere());
        }}
      />
    </>
  );
}

/** The theme and the language as submenus of the account menu, each one when it is not in the top bar. */
function PreferenceItems({
  actions,
  locale,
  locales,
}: {
  actions: Pick<ShellActions, "setPreference">;
  locale: string;
  locales: readonly string[];
}) {
  const t = useTranslations("shell");
  const shellTheme = useShellTheme();
  const chooseTheme = useThemeChoice(
    shellTheme?.setTheme ?? (() => undefined),
    actions.setPreference,
  );
  const language = useLanguageChoice(locale, actions.setPreference);
  const withTheme = shellTheme !== null && placementOf("theme") === "elsewhere";
  const withLanguage = locales.length > 1 && placementOf("language") === "elsewhere";
  if (!withTheme && !withLanguage) return null;
  const ThemeIcon = themeIcons[shellTheme?.theme ?? "system"];
  return (
    <>
      {withTheme ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger data-testid="menu-theme">
            <ThemeIcon aria-hidden="true" />
            {t("theme")}
            <span className="ms-auto ps-3 text-[13px] text-muted">
              {t(`themes.${shellTheme.theme}`)}
            </span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={shellTheme.theme} onValueChange={chooseTheme}>
              {THEMES.map((value) => (
                <DropdownMenuRadioItem key={value} value={value}>
                  {t(`themes.${value}`)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : null}
      {withLanguage ? (
        <DropdownMenuSub>
          <DropdownMenuSubTrigger
            data-testid="menu-language"
            aria-busy={language.pending || undefined}
          >
            <Languages aria-hidden="true" />
            {t("language")}
            <span className="ms-auto ps-3 text-[13px] text-muted">{languageName(locale)}</span>
          </DropdownMenuSubTrigger>
          <DropdownMenuSubContent>
            <DropdownMenuRadioGroup value={locale} onValueChange={language.choose}>
              {locales.map((value) => (
                <DropdownMenuRadioItem key={value} value={value} lang={value}>
                  {languageName(value)}
                </DropdownMenuRadioItem>
              ))}
            </DropdownMenuRadioGroup>
          </DropdownMenuSubContent>
        </DropdownMenuSub>
      ) : null}
    </>
  );
}
