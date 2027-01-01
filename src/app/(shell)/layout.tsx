import type { Metadata } from "next";
import { cookies, headers } from "next/headers";
import type { ReactNode } from "react";
import { getLocale } from "next-intl/server";
import {
  AppShell,
  BrandStyle,
  type ShellActions,
  type ShellEntry,
  type ShellOrganization,
  type ShellTheme,
} from "@/components/shell";
import { foldedGroupsOf } from "@/components/shell/nav-groups";
import { accountNavFor, NewsQuestion } from "@/features/account";
import {
  setPreferenceAction,
  signOutAction,
  signOutEverywhereAction,
  switchOrganizationAction,
} from "@/features/auth";
import {
  companyGateCovers,
  gateAsksForNews,
  listOrganizations,
  loadFeatures,
  loadLocales,
  loadOAuthProviders,
  loadSaas,
  peekContext,
  requireFrameContext,
} from "@/features/auth/server";
import { allNav } from "@/features/navigation";
import {
  ClosingNotice,
  createCompanyAction,
  endSupportAction,
  navFor,
  OtherTabDialog,
  SupportBanner,
  SupportModeProvider,
} from "@/features/organizations";
import { AiSearch, hasAiSearch } from "@/features/ai-search";
import { AppNotices, NeedSheet } from "@/features/notices";
import { UploadTray } from "@/features/uploads";
import { AgencyStrip, agencyStrip, enterClientAction } from "@/features/agency";
import { clientsTabsShow, listEnterable } from "@/features/agency/server";
import { currentCompanySite } from "@/features/site/server";
import { brandCss } from "@/lib/design/brand";
import { markOf } from "@/lib/drawn-for";
import { PageMarkProvider } from "@/lib/drawn-for/use-file-address";
import { NONCE_HEADER } from "@/lib/security/nonce";
import { clientsAt, existsAtCompany, signedTitle } from "@/lib/site";
import {
  can,
  filterNav,
  needsCompany,
  shownRole,
  workSpaceOf,
  splitMobile,
  tabsOf,
  type NavEntry,
} from "@/lib/session";
import { NAV_FOLDED_COOKIE, SIDEBAR_COOKIE, THEME_COOKIE } from "@/lib/session/cookies";
import { shownThemeOf } from "@/lib/session/theme";
import { frontendConfig, publicConfig } from "../../../tenshi-web.config";

const actions: ShellActions = {
  setPreference: setPreferenceAction,
  signOut: signOutAction,
  signOutEverywhere: signOutEverywhereAction,
  switchOrganization: switchOrganizationAction,
  createCompany: createCompanyAction,
  enterClient: enterClientAction,
};

/**
 * The company's brand signs the tab too: the same name as in the menu. Without one it is the name of the site, also when
 * the backend does not answer: a title that fails would leave the error page with none.
 */
export async function generateMetadata(): Promise<Metadata> {
  const branding = (await peekContext())?.context.branding ?? null;
  return branding === null ? {} : { title: signedTitle(branding.displayName) };
}

/** Every signed-in page: the session and its context are required here, once per request. */
export default async function ShellLayout({ children }: Readonly<{ children: ReactNode }>) {
  // Without the gate of the terms: a layout is not drawn again from page to page, so the pages decide it
  const { session, context } = await requireFrameContext();
  // An account that works in no company yet reaches its account; the pages send it to /welcome for the rest of the app
  // (requireContext: a layout is not drawn again from page to page, so it never decides where the person goes)
  const noCompany = needsCompany(context);
  const [locale, locales, cookieStore, saas, requestHeaders, features, providers] =
    await Promise.all([
      getLocale(),
      loadLocales(),
      cookies(),
      loadSaas(),
      headers(),
      loadFeatures(),
      loadOAuthProviders(),
    ]);
  // The Roles tab of the company exists only where each company edits its roles; the Brand and Clients tabs only where
  // the app turns company branding and client spaces on
  const everywhere = accountNavFor(
    navFor(allNav, saas.customRoles, {
      branding: saas.branding !== "off",
      subAccounts: await clientsTabsShow(session, context, saas),
    }),
    {
      sessions: features.SESSIONS_PAGE,
      connected: providers.length > 0,
      privacy: features.PRIVACY_PAGE,
    },
  );
  // At the own domain of a company the menu has no platform: those pages are only at the main address
  const site = await currentCompanySite();
  const placed =
    site === null ? everywhere : everywhere.filter((entry) => existsAtCompany(entry.href));
  // Without a company the menu has only what it can open: its account
  const nav = noCompany ? placed.filter((entry) => !companyGateCovers(entry.href)) : placed;
  // Who was never asked about the news is asked once. Not while they must accept the terms (that screen asks it too),
  // nor before they have a company to work in
  const askNews =
    !noCompany && context.consentsMissing.length === 0 && (await gateAsksForNews(context));
  // The brand the company wears (the backend sends it only when the switch and the plan allow it)
  const branding = context.branding;
  const companyBrand =
    branding === null
      ? null
      : {
          name: branding.displayName,
          logo: branding.logoSrc,
          poweredBy: branding.hidePoweredBy ? null : publicConfig.brandName,
        };
  // The companies of the person (multi-tenant): asked first, because an agency among them shows its client spaces
  const listed = context.tenancy === "multi" ? await listOrganizations(session) : null;
  const mine = listed?.ok === true ? listed.value : [];
  // The client spaces an agency person may enter: asked for people inside an agency or one of its clients, and for
  // anyone with an agency among their companies (the list tells which agency a client space they are in belongs to)
  const inAgency =
    context.organization?.kind === "agency" ||
    context.organization?.kind === "client" ||
    mine.some((item) => item.kind === "agency");
  const listing = saas.subAccounts && inAgency ? await listEnterable(session) : null;
  const enterable = listing?.ok === true ? listing.value : [];
  // Only the clients of the agency the person is in now (the agency itself, or one of its client spaces): from any
  // other company the switcher lists none, so the clients of an agency never mix with a company that is not of it
  const agencyNow =
    context.organization?.kind === "agency"
      ? context.organization.id
      : enterable.find((item) => item.id === context.organization?.id)?.agencyId;
  const clientGroups = new Map<
    string,
    { id: string; name: string; suspended: boolean; paused: boolean; current: boolean }[]
  >();
  for (const item of site === null ? enterable : clientsAt(site, enterable, mine)) {
    if (agencyNow === undefined || item.agencyId !== agencyNow) continue;
    const group = clientGroups.get(item.agencyName) ?? [];
    group.push({
      id: item.id,
      name: item.name,
      suspended: item.status === "suspended",
      paused: item.paused,
      current: item.id === context.organization?.id,
    });
    clientGroups.set(item.agencyName, group);
  }
  // Inside a client space entered through the agency: it is marked in its group, never listed as one more company
  const inClientGroup = [...clientGroups.values()].some((items) =>
    items.some((item) => item.current),
  );

  // Plain data only: the `visible` rule of an entry is a function and stays on the server
  const toShell = ({
    id,
    area,
    labelKey,
    icon,
    href,
    order,
    mobile,
    group,
  }: NavEntry): ShellEntry => ({
    id,
    area,
    labelKey,
    icon,
    href,
    order,
    mobile,
    ...(group === undefined ? {} : { group }),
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
    organizations = mine;
    if (
      context.organization !== null &&
      !inClientGroup &&
      organizations.every((item) => !item.current)
    ) {
      organizations = [
        ...organizations,
        {
          id: context.organization.id,
          name: context.organization.name,
          role: context.organization.role,
          roleName: context.role.name,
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
    site === null && context.tenancy === "multi" && can(context, "organization.get_all")
      ? "/platform/organizations"
      : null;

  const theme: ShellTheme = shownThemeOf(cookieStore.get(THEME_COOKIE)?.value, context.theme);
  const shell = (
    <AppShell
      props={{
        brand: site?.brand.displayName ?? publicConfig.brandName,
        user: { name: context.user.name, email: context.user.email, role: shownRole(context) },
        tenancy: context.tenancy,
        organizationName: context.organization?.name ?? null,
        space: workSpaceOf(context),
        organizations,
        canCreateCompany: context.canCreateOrganization,
        companyLimitReached,
        pendingInvitations: context.tenancy === "multi" ? context.pendingInvitations : 0,
        allCompaniesHref,
        companyBrand,
        clientGroups: [...clientGroups].map(([agencyName, items]) => ({ agencyName, items })),
        groups,
        tabs: tabs.map(toShell),
        theme,
        locale,
        locales,
        actions,
        // The cookie is the person's last choice; without one, the project's default applies
        sidebarCollapsed:
          cookieStore.get(SIDEBAR_COOKIE)?.value === undefined
            ? frontendConfig.LAYOUT.SIDEBAR.START_COLLAPSED
            : cookieStore.get(SIDEBAR_COOKIE)?.value === "1",
        foldedGroups: foldedGroupsOf(cookieStore.get(NAV_FOLDED_COOKIE)?.value),
      }}
    >
      <BrandStyle
        css={brandCss(branding?.accent ?? null)}
        nonce={requestHeaders.get(NONCE_HEADER) ?? undefined}
      />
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
        {(() => {
          const strip = agencyStrip(context);
          return strip === null ? null : <AgencyStrip {...strip} />;
        })()}
        <ClosingNotice />
        <AppNotices />
        {askNews ? <NewsQuestion /> : null}
        <NeedSheet />
        {/* A consent the backend says is missing (a social sign-up, a new version of the terms) stops the app pages:
            each page calls `requireContext`, which sends the person to `/accept-terms` before it runs, on the server */}
        <PageMarkProvider value={markOf(session)}>{children}</PageMarkProvider>
        <OtherTabDialog companyName={context.organization?.name ?? null} />
        {/* The uploads on their way, in a corner of every page (only with the module uploads on) */}
        {context.modules.has("uploads") ? <UploadTray /> : null}
      </SupportModeProvider>
    </AppShell>
  );
  // Ctrl+K also asks the AI and looks in the sources, for who may; for the others it is the list of screens
  if (!frontendConfig.LAYOUT.COMMAND_PALETTE || !hasAiSearch(context)) return shell;
  return <AiSearch scope={markOf(session)}>{shell}</AiSearch>;
}
