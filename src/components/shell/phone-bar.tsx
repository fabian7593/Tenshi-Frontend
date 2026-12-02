"use client";

import { Search } from "lucide-react";
import { useTranslations } from "next-intl";
import { IconButton } from "@/components/ui";
import { usePalette } from "./command-center";
import { Logo } from "./logo";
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
}: {
  props: ShellProps;
  theme: ShellTheme;
  onThemeChange: (theme: ShellTheme) => void;
}) {
  const t = useTranslations("shell");
  const palette = usePalette();
  return (
    <header className="flex items-center gap-2 bg-surface px-4 pt-3.5 md:hidden">
      <Logo brand={props.brand} size={30} withWordmark={false} />
      <div className="me-auto min-w-0">
        {props.tenancy === "multi" ? (
          <OrgSwitcher
            name={props.organizationName}
            organizations={props.organizations}
            switchOrganization={props.actions.switchOrganization}
            filled
          />
        ) : null}
      </div>
      <IconButton label={t("search")} variant="filled" tooltip={false} onClick={palette.open}>
        <Search aria-hidden="true" />
      </IconButton>
      <NotificationsButton variant="filled" />
      <ThemeMenu
        theme={theme}
        onChange={onThemeChange}
        setPreference={props.actions.setPreference}
        variant="filled"
      />
    </header>
  );
}
