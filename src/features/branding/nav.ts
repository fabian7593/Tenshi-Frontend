import type { NavEntry } from "@/lib/session";

/** The tab "Brand" of the company page: it exists only where the app turns company branding on (`ORG_BRANDING`). */
export const BRAND_TAB_ID = "org.brand";

/**
 * The tab is a menu entry under the company (`org.home`), like the other tabs. It needs `organization.update` (the
 * person who may rename the company may dress it); the page and the backend check it again.
 */
export const brandingNav: NavEntry[] = [
  {
    id: BRAND_TAB_ID,
    area: "org",
    labelKey: "branding.nav.title",
    icon: "palette",
    href: "/org/brand",
    requires: { anyOf: ["organization.update"] },
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 40,
    mobile: "more",
    parent: "org.home",
  },
];
