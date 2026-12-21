import type { NavEntry } from "@/lib/session";

/**
 * The modules of the application, read only (spec 130, step 1). No `module`: the list belongs to the core module
 * `config`, always on. The admin of a company never holds `module.read`.
 */
export const modulesNav: NavEntry[] = [
  {
    id: "platform.modules",
    group: "operations",
    area: "platform",
    labelKey: "modules.nav.title",
    icon: "blocks",
    href: "/platform/modules",
    requires: { anyOf: ["module.read"] },
    order: 98,
    mobile: "more",
  },
];
