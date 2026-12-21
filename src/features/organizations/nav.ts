import type { NavEntry } from "@/lib/session";

/** The tab "Roles" of the company page: it exists only where each company edits its roles (`org_custom_roles`). */
export const ROLES_TAB_ID = "org.roles";

/**
 * The company list of the platform and the tabs of the company page (Members, Invitations, Roles and
 * Settings). The tabs are not menu entries: the menu shows one "Company" entry (`org.home`), lit on every tab. Each tab
 * still closes its own page: members need `organization.member_read`, invitations `organization.invite`, roles
 * `organization.role_manage`, and the settings are for everyone inside a company, because leaving a company is for
 * every member. In the end the backend decides.
 */
export const organizationsNav: NavEntry[] = [
  {
    id: "platform.organizations",
    group: "people",
    area: "platform",
    labelKey: "organizations.nav.title",
    icon: "building",
    href: "/platform/organizations",
    module: "organizations",
    requires: { anyOf: ["organization.get_all"] },
    order: 50,
    mobile: "more",
  },
  {
    id: "org.members",
    area: "org",
    labelKey: "organizations.nav.members",
    icon: "users",
    href: "/org/members",
    requires: { anyOf: ["organization.member_read"] },
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 10,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: "org.invitations",
    area: "org",
    labelKey: "organizations.nav.invitations",
    icon: "users",
    href: "/org/invitations",
    requires: { anyOf: ["organization.invite"] },
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 20,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: ROLES_TAB_ID,
    area: "org",
    labelKey: "organizations.nav.roles",
    icon: "shield",
    href: "/org/roles",
    requires: { anyOf: ["organization.role_manage"] },
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 30,
    mobile: "more",
    parent: "org.home",
  },
  {
    id: "org.settings",
    area: "org",
    labelKey: "organizations.nav.settings",
    icon: "settings",
    href: "/org/settings",
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 90,
    mobile: "more",
    parent: "org.home",
  },
];

/**
 * The entries of the app for an app that does or does not let each company edit its roles: without it the Roles tab is
 * not there (no tab, no palette entry, no page).
 */
export const navFor = (
  entries: readonly NavEntry[],
  customRoles: boolean,
  switches: { branding?: boolean; subAccounts?: boolean } = {},
): NavEntry[] =>
  entries.filter(
    (entry) =>
      (customRoles || entry.id !== ROLES_TAB_ID) &&
      (switches.branding !== false || entry.id !== BRAND_TAB_ID) &&
      (switches.subAccounts !== false || !AGENCY_TAB_IDS.has(entry.id)),
  );

/** The tab "Brand" (it exists only where the app turns company branding on) and the tabs of the agency. */
const BRAND_TAB_ID = "org.brand";
const AGENCY_TAB_IDS = new Set(["org.clients", "org.team_access"]);
