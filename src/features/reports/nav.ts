import type { NavEntry } from "@/lib/session";

export const REPORTS_HREF = "/reports";

/** The dashboards (step 6): for everybody who may use the reports, in their company; and for the super admin, of the platform. */
export const reportsNav: NavEntry[] = [
  {
    id: "app.reports",
    area: "app",
    labelKey: "reports.nav",
    icon: "layout",
    href: REPORTS_HREF,
    module: "reports",
    requires: { anyOf: ["report.use"] },
    visible: (context) =>
      context.tenancy === "single" ||
      context.organization !== null ||
      context.role.systemKey === "super_admin",
    order: 9,
    mobile: "more",
  },
];
