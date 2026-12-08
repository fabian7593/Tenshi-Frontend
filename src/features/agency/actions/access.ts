"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { getAgencyAccess, keepAgency, removeAgency, removeRule, setRule } from "../dal/access";
import { confirmsName } from "../rules";
import type { AgencyState } from "../schemas";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const ROLE_CODE = /^[A-Za-z0-9_.-]{1,64}$/;

const failed = (error: Parameters<typeof errorViewOf>[0]): AgencyState => ({
  view: errorViewOf(error),
});

const refuse = (field: string, code: string): AgencyState => ({
  view: { kind: "refused", issues: [{ field, code }] },
});

/**
 * Sets what one role of the agency gets inside the spaces and where (all of them, or only the assigned ones). The
 * selects offer only what the person may give; the backend decides again (`403 forbidden_level`). The sessions of that
 * role in the spaces close at once, and the screen says so before saving.
 */
export async function setRuleAction(
  agencyRole: string,
  clientRole: string,
  scope: string,
): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.client_manage")) return { view: NO_PERMISSION };
  if (!ROLE_CODE.test(agencyRole)) return refuse("agency_role", "invalid");
  if (!ROLE_CODE.test(clientRole)) return refuse("client_role", "invalid");
  if (scope !== "all" && scope !== "assigned") return refuse("scope", "invalid");
  const result = await setRule(session, { agencyRole, clientRole, scope });
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/team-access");
  return { ok: true };
}

/** Removes the rule of one agency role: that role no longer enters the spaces (their sessions in them close). */
export async function removeRuleAction(agencyRole: string): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.client_manage")) return { view: NO_PERMISSION };
  if (!ROLE_CODE.test(agencyRole)) return refuse("agency_role", "invalid");
  const result = await removeRule(session, agencyRole);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/team-access");
  return { ok: true };
}

/** The client keeps the agency as a collaborator with a role (never the owner). Needs `organization.transfer`. */
export async function keepAgencyAction(roleCode: string): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.transfer")) return { view: NO_PERMISSION };
  if (!ROLE_CODE.test(roleCode)) return refuse("role_code", "invalid");
  const result = await keepAgency(session, roleCode);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/settings");
  return { ok: true };
}

/**
 * The client removes the agency for good (irreversible). The typed name is the one of the agency, checked here against
 * what the backend says it is. The people of the agency lose their access at once.
 */
export async function removeAgencyAction(typedName: string): Promise<AgencyState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.transfer")) return { view: NO_PERMISSION };
  const current = await getAgencyAccess(session);
  if (!current.ok) return failed(current.error);
  if (!confirmsName(typedName, current.value.agencyName)) return refuse("confirm", "invalid");
  const result = await removeAgency(session);
  if (!result.ok) return failed(result.error);
  revalidatePath("/", "layout");
  return { ok: true };
}
