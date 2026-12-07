import type { NavEntry } from "@/lib/session";

/**
 * The plans of the platform (the price page is public and has no menu entry). They exist only where the module billing
 * is on, and need the permission to read the plans; every action asks for its own permission again, and the backend
 * decides in the end.
 */
export const billingNav: NavEntry[] = [
  {
    id: "platform.plans",
    area: "platform",
    labelKey: "billing.nav.plans",
    icon: "tag",
    href: "/platform/plans",
    module: "billing",
    requires: { anyOf: ["plan.get_all", "plan.update"] },
    order: 60,
    mobile: "more",
  },
];
