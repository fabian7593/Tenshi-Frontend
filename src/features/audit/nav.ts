import type { NavEntry } from "@/lib/session";

export const auditNav: NavEntry[] = [
  {
    id: "platform.audit",
    group: "operations",
    area: "platform",
    labelKey: "audit.nav.title",
    icon: "scroll",
    href: "/platform/audit",
    module: "audit",
    requires: { anyOf: ["audit.get_all"] },
    order: 30,
    mobile: "more",
  },
];
