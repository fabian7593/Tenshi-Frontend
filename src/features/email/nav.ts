import type { NavEntry } from "@/lib/session";

/** The menu entries of this feature (spec 130, phase 4, step 6). */
export const emailNav: NavEntry[] = [
  {
    id: "platform.email",
    group: "operations",
    area: "platform",
    labelKey: "email.nav.title",
    icon: "mail",
    href: "/platform/email",
    module: "email",
    requires: { anyOf: ["send_mail.create"] },
    order: 45,
    mobile: "more",
  },
];
