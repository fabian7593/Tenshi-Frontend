import { canAny, type SessionContext } from "./context";

/**
 * What only the people who run the app hold: with one of these a role of the project works for the platform, not only
 * with the app. A project adds here the permission of its own staff pages.
 */
const STAFF_PERMISSIONS = [
  "user.get_all",
  "role.manage",
  "audit.get_all",
  "log.get_all",
  "job.get_all",
  "module.read",
  "organization.get_all",
  "plan.update",
  "coupon.update",
  "payment.update",
  "subscription.get_all",
  "subscription.metrics_read",
  "upload.storage",
  "send_mail.create",
];

/**
 * The person runs the platform now: the super admin, or somebody of its team (a role of the project) who is not inside
 * a company. In a SaaS without companies the admin does too. The start page of the platform is theirs.
 */
export function runsPlatform(context: SessionContext): boolean {
  const { systemKey, level } = context.role;
  if (systemKey === "super_admin") return true;
  if (context.organization !== null || systemKey === "client" || systemKey === "owner")
    return false;
  if (context.tenancy === "multi") return systemKey === null && level > 10;
  return systemKey === "admin" || canAny(context, STAFF_PERMISSIONS);
}

/**
 * An account that works in no company yet (multi mode): it must create one or join one before anything else. The people
 * who run the platform (super admin, staff) have no company and do not need one.
 */
export const needsCompany = (context: SessionContext): boolean =>
  context.tenancy === "multi" && context.organization === null && !runsPlatform(context);

export type AreaPath = "/app" | "/org" | "/platform";

/**
 * Where a user lands after signing in: who runs the platform on /platform, the owners and admins of a company on /org,
 * everyone else on /app. Uses the system key of the role, never a role id. It is always a page this person can open.
 */
export function landingPath(context: SessionContext): AreaPath {
  if (runsPlatform(context)) return "/platform";
  const key = context.role.systemKey;
  if ((key === "admin" || key === "owner") && context.organization !== null) return "/org";
  return "/app";
}

/** Where the person is working now, to say it on every page: the platform, a company, or none yet. */
export interface WorkSpace {
  kind: "platform" | "none" | "company" | "agency" | "client";
  /** The name of the company (`null` in the platform and without one). */
  name: string | null;
  /** The agency of a client space, only for the people of that agency: a client never learns there is one. */
  agency: string | null;
}

/** The space of the session; `null` in a SaaS without companies, where there is only one. */
export function workSpaceOf(context: SessionContext): WorkSpace | null {
  if (context.tenancy !== "multi") return null;
  const { organization, agencyAccess } = context;
  if (organization === null)
    return { kind: runsPlatform(context) ? "platform" : "none", name: null, agency: null };
  if (agencyAccess !== null)
    return { kind: "client", name: organization.name, agency: agencyAccess.agencyName };
  return {
    kind: organization.kind === "agency" ? "agency" : "company",
    name: organization.name,
    agency: null,
  };
}
