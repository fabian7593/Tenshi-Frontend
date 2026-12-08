"use client";

import { Menu, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/ui";
import { frontendConfig } from "../../../tenshi-web.config";
import { usePalette } from "./command-center";
import { Logo } from "./logo";
import { CreditsChip } from "@/features/credits/components/credits-chip";
import { NotificationsButton } from "./notifications-button";
import { OrgSwitcher } from "./org-switcher";
import { ThemeMenu } from "./theme-menu";
import type { ShellProps, ShellTheme } from "./types";

/**
 * Top block of the phone (structure of option C): logo, organization, and filled icon buttons. The page header
 * that follows shares its surface and rounded bottom corners, so both read as one colored block.
 */
export function PhoneBar({
  props,
  theme,
  onThemeChange,
  onOpenDrawer,
}: {
  props: ShellProps;
  theme: ShellTheme;
  onThemeChange: (theme: ShellTheme) => void;
  /** Given only when `LAYOUT.MOBILE_NAVIGATION` is "drawer": shows the hamburger button. */
  onOpenDrawer?: (() => void) | undefined;
}) {
  const t = useTranslations("shell");
  const palette = usePalette();
  return (
    <header className="flex items-center gap-2 bg-surface px-4 pt-3.5 md:hidden">
      {onOpenDrawer === undefined ? null : (
        <IconButton label={t("openMenu")} variant="filled" tooltip={false} onClick={onOpenDrawer}>
          <Menu aria-hidden="true" />
        </IconButton>
      )}
      <Logo
        brand={props.companyBrand?.name ?? props.brand}
        image={props.companyBrand?.logo ?? null}
        size={30}
        withWordmark={false}
      />
      <div className="me-auto min-w-0">
        {props.tenancy === "multi" ? (
          <OrgSwitcher
            name={props.organizationName}
            organizations={props.organizations}
            switchOrganization={props.actions.switchOrganization}
            createCompany={props.actions.createCompany}
            canCreateCompany={props.canCreateCompany === true}
            companyLimitReached={props.companyLimitReached === true}
            pendingInvitations={props.pendingInvitations ?? 0}
            allCompaniesHref={props.allCompaniesHref ?? null}
            clientGroups={props.clientGroups ?? []}
            enterClient={props.actions.enterClient}
            mode="sheet"
            filled
          />
        ) : null}
      </div>
      {frontendConfig.LAYOUT.COMMAND_PALETTE ? (
        <IconButton label={t("search")} variant="filled" tooltip={false} onClick={palette.open}>
          <Search aria-hidden="true" />
        </IconButton>
      ) : null}
      <CreditsChip />
      <NotificationsButton variant="filled" />
      {frontendConfig.THEME.USER_CAN_CHANGE ? (
        <ThemeMenu
          theme={theme}
          onChange={onThemeChange}
          setPreference={props.actions.setPreference}
          variant="filled"
        />
      ) : null}
    </header>
  );
}
