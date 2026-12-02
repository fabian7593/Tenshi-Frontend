import { cookies } from "next/headers";
import type { ReactNode } from "react";
import { getLocale } from "next-intl/server";
import {
  AppShell,
  type ShellActions,
  type ShellOrganization,
  type ShellTheme,
} from "@/components/shell";
import {
  setPreferenceAction,
  signOutAction,
  signOutEverywhereAction,
  switchOrganizationAction,
} from "@/features/auth";
import { listOrganizations, requireContext } from "@/features/auth/server";
import { allNav } from "@/features/navigation";
import { LOCALES } from "@/lib/i18n/locale";
import { filterNav, splitMobile } from "@/lib/session";
import { SIDEBAR_COOKIE, THEME_COOKIE } from "@/lib/session/cookies";
import { frontendConfig, publicConfig } from "../../../tenshi-web.config";

const actions: ShellActions = {
  setPreference: setPreferenceAction,
  signOut: signOutAction,
  signOutEverywhere: signOutEverywhereAction,
  switchOrganization: switchOrganizationAction,
};

/** Every signed-in page: the session and its context are required here, once per request. */
export default async function ShellLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { session, context } = await requireContext();
  const [locale, cookieStore] = await Promise.all([getLocale(), cookies()]);

  // Plain data only: the `visible` rule of an entry is a function and stays on the server
  const groups = filterNav(allNav, context).map((group) => ({
    area: group.area,
    entries: group.entries.map(({ id, area, labelKey, icon, href, order, mobile }) => ({
      id,
      area,
      labelKey,
      icon,
      href,
      order,
      mobile,
    })),
  }));
  const { tabs } = splitMobile(filterNav(allNav, context));

  let organizations: ShellOrganization[] = [];
  if (context.tenancy === "multi") {
    const listed = await listOrganizations(session);
    organizations = listed.ok ? listed.value : [];
    if (context.organization !== null && organizations.every((item) => !item.current)) {
      organizations = [
        ...organizations,
        { id: context.organization.id, name: context.organization.name, current: true },
      ];
    }
  }

  const saved = cookieStore.get(THEME_COOKIE)?.value;
  const theme: ShellTheme = saved === "light" || saved === "dark" ? saved : context.theme;
  return (
    <AppShell
      props={{
        brand: publicConfig.brandName,
        user: { name: context.user.name, email: context.user.email },
        tenancy: context.tenancy,
        organizationName: context.organization?.name ?? null,
        organizations,
        groups,
        tabs: tabs.map(({ id, area, labelKey, icon, href, order, mobile }) => ({
          id,
          area,
          labelKey,
          icon,
          href,
          order,
          mobile,
        })),
        theme,
        locale,
        locales: LOCALES.filter((item) => publicConfig.locales.includes(item)),
        actions,
        // The cookie is the person's last choice; without one, the project's default applies
        sidebarCollapsed:
          cookieStore.get(SIDEBAR_COOKIE)?.value === undefined
            ? frontendConfig.LAYOUT.SIDEBAR.START_COLLAPSED
            : cookieStore.get(SIDEBAR_COOKIE)?.value === "1",
      }}
    >
      {children}
    </AppShell>
  );
}
