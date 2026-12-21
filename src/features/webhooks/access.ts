import { can, hasModule } from "@/lib/session";
import type { SessionContext } from "@/lib/session";
import { WEBHOOK_MANAGE } from "./nav";

/**
 * Whether this person manages webhooks where they are: the module is on and, for the destinations of the platform, they
 * are the super admin; for the others their role has `webhook.manage` (the owner and the admins of a company).
 */
export function mayManageWebhooks(context: SessionContext, platform: boolean): boolean {
  if (!hasModule(context, "webhooks")) return false;
  if (platform) return context.role.systemKey === "super_admin";
  if (context.tenancy === "multi" && context.organization === null) return false;
  return can(context, WEBHOOK_MANAGE);
}
