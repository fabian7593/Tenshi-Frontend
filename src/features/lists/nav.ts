import type { NavEntry } from "@/lib/session";

/** The lists of options of the platform (module `udc`): whoever runs the SaaS decides what its forms offer. */
export const listsNav: NavEntry[] = [
  {
    id: "platform.lists",
    group: "operations",
    area: "platform",
    labelKey: "lists.nav.title",
    icon: "list",
    href: "/platform/lists",
    module: "udc",
    requires: { anyOf: ["unit_dynamic_central.get_all"] },
    order: 28,
    mobile: "more",
  },
];
