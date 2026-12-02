import type { NavEntry } from "@/lib/session";

/** Roles and permissions of the platform. */
export const rolesNav: NavEntry[] = [
  {
    id: "platform.roles",
    area: "platform",
    labelKey: "roles.nav.title",
    icon: "shield",
    href: "/platform/roles",
    module: "roles",
    requires: { anyOf: ["role.get_all"] },
    order: 20,
    mobile: "more",
  },
];
