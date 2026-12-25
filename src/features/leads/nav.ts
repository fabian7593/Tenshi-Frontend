import type { NavEntry } from "@/lib/session";

/** The contacts of the landing (specs/150-landing.md, section 5). */
export const leadsNav: NavEntry[] = [
  {
    id: "platform.leads",
    group: "business",
    area: "platform",
    labelKey: "leads.nav.title",
    icon: "inbox",
    href: "/platform/leads",
    module: "leads",
    requires: { anyOf: ["lead.get_all"] },
    order: 59,
    mobile: "more",
  },
];
