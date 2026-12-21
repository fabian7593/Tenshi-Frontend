import type { NavEntry, SessionContext } from "@/lib/session";

/** Who sees which area (specs/030-roles-and-navigation.md, sections 1 and 2). Uses system keys, never role ids. */
export const sees = {
  /** Anyone who works inside a company (a member sees at least its settings, to leave it). */
  organization: (context: SessionContext): boolean =>
    context.tenancy === "multi" &&
    (context.organization !== null ||
      context.role.systemKey === "owner" ||
      context.role.systemKey === "admin"),
  platform: (context: SessionContext): boolean =>
    context.role.systemKey === "super_admin" ||
    (context.role.systemKey === "admin" && context.tenancy === "single"),
};

/** The start page of each area. The modules add their own entries next to these. */
export const homeNav: NavEntry[] = [
  {
    id: "app.home",
    area: "app",
    labelKey: "home.nav.workspace",
    icon: "home",
    href: "/app",
    order: 0,
    mobile: "tab",
  },
  {
    id: "org.home",
    area: "org",
    labelKey: "home.nav.organization",
    icon: "building",
    href: "/org",
    visible: sees.organization,
    order: 0,
    mobile: "tab",
  },
  {
    id: "platform.home",
    area: "platform",
    labelKey: "home.nav.platform",
    icon: "layout",
    href: "/platform",
    visible: sees.platform,
    order: 0,
    mobile: "tab",
  },
];
