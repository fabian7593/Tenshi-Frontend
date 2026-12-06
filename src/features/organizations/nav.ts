import type { NavEntry } from "@/lib/session";
import { organizationsNav as generatedNav } from "./nav.generated";

/**
 * The company list of the platform (generated) and the settings of the company the person works in: everyone who is
 * inside a company sees it, because leaving a company is for every member. What each tab lets do is decided by the
 * permissions (`organization.update`, `organization.close`) and, in the end, by the backend.
 */
export const organizationsNav: NavEntry[] = [
  ...generatedNav,
  {
    id: "org.settings",
    area: "org",
    labelKey: "organizations.nav.settings",
    icon: "settings",
    href: "/org/settings",
    visible: (context) => context.tenancy === "multi" && context.organization !== null,
    order: 90,
    mobile: "more",
  },
];
