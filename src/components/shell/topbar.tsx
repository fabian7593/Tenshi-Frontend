"use client";

import { Menu, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { Button, IconButton } from "@/components/ui";
import { usePalette } from "./command-center";
import { LanguageMenu } from "./language-menu";
import { CreditsChip } from "@/features/credits/components/credits-chip";
import { NotificationsButton } from "./notifications-button";
import { OrgSwitcher } from "./org-switcher";
import { placementOf } from "./placement";
import { ThemeMenu } from "./theme-menu";
import type { ShellProps, ShellTheme } from "./types";
import { UserMenu } from "./user-menu";

/** Top bar of tablets and computers (768 px and up). Under 1024 px it also holds the button of the drawer. */
export function Topbar({
  props,
  theme,
  onThemeChange,
  onOpenDrawer,
}: {
  props: ShellProps;
  theme: ShellTheme;
  onThemeChange: (theme: ShellTheme) => void;
  onOpenDrawer: () => void;
}) {
  const t = useTranslations("shell");
  const palette = usePalette();
  const { actions } = props;
  // Only the company, the credits, the notifications and the account by default: LAYOUT.TOPBAR adds the rest
  return (
    <header className="hidden items-center gap-3 border-b border-border bg-surface px-4 py-3 md:flex lg:px-7">
      <IconButton label={t("openMenu")} onClick={onOpenDrawer} className="lg:hidden">
        <Menu aria-hidden="true" />
      </IconButton>
      {placementOf("search") === "bar" ? (
        <Button
          variant="secondary"
          onClick={palette.open}
          aria-keyshortcuts="Control+K Meta+K"
          className="min-w-0 max-w-[460px] flex-1 justify-start font-medium text-muted hover:text-text"
        >
          <Search aria-hidden="true" />
          <span className="truncate">{t("searchPlaceholder")}</span>
          <kbd className="ms-auto rounded-sm border border-border px-1.5 py-0.5 text-[11px] font-semibold text-muted max-lg:hidden">
            Ctrl K
          </kbd>
        </Button>
      ) : null}
      <div className="ms-auto flex items-center gap-2">
        {props.tenancy === "multi" ? (
          <OrgSwitcher
            name={props.organizationName}
            space={props.space ?? null}
            organizations={props.organizations}
            switchOrganization={actions.switchOrganization}
            createCompany={actions.createCompany}
            canCreateCompany={props.canCreateCompany === true}
            companyLimitReached={props.companyLimitReached === true}
            pendingInvitations={props.pendingInvitations ?? 0}
            allCompaniesHref={props.allCompaniesHref ?? null}
            clientGroups={props.clientGroups ?? []}
            enterClient={actions.enterClient}
          />
        ) : null}
        <CreditsChip />
        <NotificationsButton />
        {placementOf("theme") === "bar" ? (
          <ThemeMenu theme={theme} onChange={onThemeChange} setPreference={actions.setPreference} />
        ) : null}
        {placementOf("language") === "bar" ? (
          <LanguageMenu
            locale={props.locale}
            locales={props.locales}
            setPreference={actions.setPreference}
          />
        ) : null}
        <UserMenu
          user={props.user}
          actions={actions}
          locale={props.locale}
          locales={props.locales}
        />
      </div>
    </header>
  );
}
