import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { getLocale } from "next-intl/server";
import {
  AppShell,
  type ShellActions,
  type ShellEntry,
  type ShellOrganization,
  type ShellTheme,
} from "@/components/shell";
import {
  setPreferenceAction,
  signOutAction,
  signOutEverywhereAction,
  switchOrganizationAction,
} from "@/features/auth";
import { listOrganizations, loadSaas, requireContext } from "@/features/auth/server";
import { allNav } from "@/features/navigation";
import {
  ClosingNotice,
  createCompanyAction,
  endSupportAction,
  navFor,
  SupportBanner,
  SupportModeProvider,
} from "@/features/organizations";
import { AppNotices, NeedSheet } from "@/features/notices";
import { LOCALES } from "@/lib/i18n/locale";
import { can, filterNav, needsCompany, splitMobile, tabsOf, type NavEntry } from "@/lib/session";
import { SIDEBAR_COOKIE, THEME_COOKIE } from "@/lib/session/cookies";
import { frontendConfig, publicConfig } from "../../../tenshi-web.config";

const actions: ShellActions = {
  setPreference: setPreferenceAction,
  signOut: signOutAction,
  signOutEverywhere: signOutEverywhereAction,
  switchOrganization: switchOrganizationAction,
  createCompany: createCompanyAction,
};

/** Every signed-in page: the session and its context are required here, once per request. */
export default async function ShellLayout({ children }: Readonly<{ children: ReactNode }>) {
  const { session, context } = await requireContext();
  // An account that works in no company yet creates one or joins one before anything else
  if (needsCompany(context)) return redirect("/welcome");
  const [locale, cookieStore, saas] = await Promise.all([getLocale(), cookies(), loadSaas()]);
  // The Roles tab of the company exists only where each company edits its roles
  const nav = navFor(allNav, saas.customRoles);

  // Plain data only: the `visible` rule of an entry is a function and stays on the server
  const toShell = ({ id, area, labelKey, icon, href, order, mobile }: NavEntry): ShellEntry => ({
    id,
    area,
    labelKey,
    icon,
    href,
    order,
    mobile,
    pageTabs: tabsOf(nav, { id }, context).map((tab) => ({
      id: tab.id,
      labelKey: tab.labelKey,
      icon: tab.icon,
      href: tab.href,
    })),
  });
  const menu = filterNav(nav, context);
  const groups = menu.map((group) => ({ area: group.area, entries: group.entries.map(toShell) }));
  const { tabs } = splitMobile(menu);

  let organizations: ShellOrganization[] = [];
  if (context.tenancy === "multi") {
    const listed = await listOrganizations(session);
    organizations = listed.ok ? listed.value : [];
    if (context.organization !== null && organizations.every((item) => !item.current)) {
      organizations = [
        ...organizations,
        {
          id: context.organization.id,
          name: context.organization.name,
          role: context.organization.role,
          current: true,
        },
      ];
    }
  }
  // The backend says why a company cannot be created now; the web never counts roles to guess it
  const companyLimitReached =
    context.tenancy === "multi" && context.createOrganizationDenied === "organization_limit";
  // The people who run the platform see every company of it
  const allCompaniesHref =
    context.tenancy === "multi" && can(context, "organization.get_all")
      ? "/platform/organizations"
      : null;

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
        canCreateCompany: context.canCreateOrganization,
        companyLimitReached,
        pendingInvitations: context.tenancy === "multi" ? context.pendingInvitations : 0,
        allCompaniesHref,
        groups,
        tabs: tabs.map(toShell),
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
      <SupportModeProvider mode={context.support?.mode ?? null}>
        {context.support === null || context.organization === null ? null : (
          <SupportBanner
            companyName={context.organization.name}
            mode={context.support.mode}
            until={context.support.until}
            reason={context.support.reason}
            leave={endSupportAction}
          />
        )}
        <ClosingNotice />
        <AppNotices />
        <NeedSheet />
        {/* A consent the backend says is missing (a social sign-up, a new version of the terms) stops the app pages:
            `requireContext` sends the person to `/accept-terms` before a page runs, on the server */}
        {children}
      </SupportModeProvider>
    </AppShell>
  );
}
