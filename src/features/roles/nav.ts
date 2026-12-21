import type { NavEntry } from "@/lib/session";

/** Roles and permissions of the platform. */
export const rolesNav: NavEntry[] = [
  {
    id: "platform.roles",
    group: "people",
    area: "platform",
    labelKey: "roles.nav.title",
    icon: "shield",
    href: "/platform/roles",
    module: "roles",
    // Managing roles, not listing them: in a multi-company app the owner and the admin of a company list the role templates
    // to give one (`role.get_all`), and the screen of the roles is for who may manage them
    requires: { anyOf: ["role.manage"] },
    order: 20,
    mobile: "more",
  },
];
