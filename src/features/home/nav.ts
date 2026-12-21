import { runsPlatform, type NavEntry, type SessionContext } from "@/lib/session";

/** Who sees which area (specs/030-roles-and-navigation.md, sections 1 and 2). Uses system keys, never role ids. */
export const sees = {
  /**
   * The start page of the app. In a SaaS with companies, who runs the platform has another one (`/platform`): two pages
   * called «start», one of them almost empty, only confuse.
   */
  start: (context: SessionContext): boolean =>
    context.tenancy === "single" || context.organization !== null || !runsPlatform(context),
  /** Anyone who works inside a company (a member sees at least its settings, to leave it). */
  organization: (context: SessionContext): boolean =>
    context.tenancy === "multi" && context.organization !== null,
  /** The super admin and the team of the platform (a role of the project, without a company). */
  platform: runsPlatform,
};

/** The start page of each area. The modules add their own entries next to these. */
export const homeNav: NavEntry[] = [
  {
    id: "app.home",
    area: "app",
    labelKey: "home.nav.workspace",
    icon: "home",
    href: "/app",
    visible: sees.start,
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
