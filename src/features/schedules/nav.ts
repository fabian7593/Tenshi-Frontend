import type { NavEntry } from "@/lib/session";

export const SCHEDULES_HREF = "/schedules";

/** What each person scheduled (step 6b): for who may schedule, in the company that is entered. */
export const schedulesNav: NavEntry[] = [
  {
    id: "app.schedules",
    area: "app",
    labelKey: "schedules.nav",
    icon: "clock",
    href: SCHEDULES_HREF,
    module: "schedules",
    requires: { anyOf: ["schedule.use"] },
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 14,
    mobile: "more",
  },
];
