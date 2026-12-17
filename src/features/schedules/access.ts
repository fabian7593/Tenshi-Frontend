import { can, hasModule } from "@/lib/session";
import type { SessionContext } from "@/lib/session";

/** Whether this person schedules things here: the module is on and their role has `schedule.use`. */
export const maySchedule = (context: SessionContext): boolean =>
  hasModule(context, "schedules") &&
  can(context, "schedule.use") &&
  (context.tenancy === "single" || context.organization !== null);
