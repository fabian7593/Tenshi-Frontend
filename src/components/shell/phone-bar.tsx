"use client";

import { Menu, Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/ui";
import { usePalette } from "./command-center";
import { Logo } from "./logo";
import { CreditsChip } from "@/features/credits/components/credits-chip";
import { NotificationsButton } from "./notifications-button";
import { OrgSwitcher } from "./org-switcher";
import { placementOf } from "./placement";
import { SpaceLine, useSpaceText } from "./space-line";
import { ThemeMenu } from "./theme-menu";
import type { ShellProps, ShellTheme } from "./types";

/** A name this short fits whole in the button of the companies on the narrowest phone (360 px), so it is not said twice. */
const FITS = 11;

/**
 * Top block of the phone (structure of option C): logo, organization, filled icon buttons, and under them the whole name
 * of the space (the button of the companies cuts a long one; inside a client, the strip of the agency says it). The page header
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
  const spaceText = useSpaceText();
  const name = props.space ? spaceText(props.space).name : "";
  return (
    <header className="flex flex-col gap-1.5 bg-surface px-4 pt-3.5 md:hidden">
      <div className="flex min-w-0 items-center gap-2">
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
              space={props.space ?? null}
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
        {placementOf("search") === "bar" ? (
          <IconButton label={t("search")} variant="filled" tooltip={false} onClick={palette.open}>
            <Search aria-hidden="true" />
          </IconButton>
        ) : null}
        <CreditsChip />
        <NotificationsButton variant="filled" />
        {placementOf("theme") === "bar" ? (
          <ThemeMenu
            theme={theme}
            onChange={onThemeChange}
            setPreference={props.actions.setPreference}
            variant="filled"
          />
        ) : null}
      </div>
      {props.space?.kind === "client" ? null : (
        <SpaceLine space={props.space} beside={name.length <= FITS ? name : undefined} compact />
      )}
    </header>
  );
}
