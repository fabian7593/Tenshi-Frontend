import { can, hasModule } from "@/lib/session";
import type { SessionContext } from "@/lib/session";

/** Whether this person uses the reports: the module is on and their role has `report.use`. */
export const mayUseReports = (context: SessionContext): boolean =>
  hasModule(context, "reports") && can(context, "report.use");
