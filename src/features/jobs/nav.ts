import type { NavEntry } from "@/lib/session";

export const TASKS_HREF = "/tasks";
export const JOBS_HREF = "/platform/jobs";

/**
 * The menu entries of the tasks (spec 130, d7): "My tasks" for everyone (what they started, like an import), and
 * "Background tasks" for the super admin under Operations (every task of the platform). Both need the queue on.
 */
export const jobsNav: NavEntry[] = [
  {
    id: "app.tasks",
    area: "app",
    labelKey: "jobs.nav.mine",
    icon: "tasks",
    href: TASKS_HREF,
    module: "queue",
    // In a SaaS with companies, the tasks belong to the company the person is in
    visible: (context) => context.tenancy === "single" || context.organization !== null,
    order: 60,
    mobile: "more",
  },
  {
    id: "platform.jobs",
    group: "operations",
    area: "platform",
    labelKey: "jobs.nav.admin",
    icon: "activity",
    href: JOBS_HREF,
    module: "queue",
    requires: { anyOf: ["job.get_all"] },
    order: 35,
    mobile: "more",
  },
];
