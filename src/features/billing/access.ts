import { can, type SessionContext } from "@/lib/session/context";

/**
 * Who may change a subscription. In a single-company app the person is the owner of what they pay, so they may. With
 * companies, the owner and the admins may (the permission `organization.billing`), and the rest see it read-only: they
 * are told to ask the owner or an admin. Hiding a button is comfort: every action asks again, and the backend decides.
 */
export function canManageBilling(context: SessionContext): boolean {
  return context.tenancy === "single" || can(context, "organization.billing");
}
