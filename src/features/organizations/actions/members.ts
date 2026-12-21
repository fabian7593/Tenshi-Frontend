"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { clearSessionCookie } from "@/lib/session/write";
import { enterCompany, requireContext } from "@/features/auth/server";
import {
  changeMemberRole,
  reactivateMember,
  removeMember,
  suspendMember,
  transferOwnership,
} from "../dal/members";
import { readId, readRoleCode } from "../members-rules";
import type { MemberState } from "../schemas";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const NOT_FOUND: ErrorView = { kind: "refused", reason: "not_found" };

const failed = (error: Parameters<typeof errorViewOf>[0]): MemberState => ({
  view: errorViewOf(error),
});

/**
 * Changes the role of a member (`PUT /organization_member/edit`). The menu only offers roles below the person, but this
 * is the closed door: the backend checks the level, the role and the permission again, and its answer is the text
 * shown (`forbidden_level`, `not_assignable`, `self_change`...).
 */
export async function changeRoleAction(memberId: unknown, roleCode: unknown): Promise<MemberState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.member_manage")) return { view: NO_PERMISSION };
  const id = readId(memberId);
  const role = readRoleCode(roleCode);
  if (id === null || role === null) return { view: NOT_FOUND };
  const result = await changeMemberRole(session, id, role);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/members");
  return { ok: true };
}

/** Removes a member from the company (`DELETE /organization_member/delete`). Leaving the company is another action. */
export async function removeMemberAction(memberId: unknown): Promise<MemberState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.member_manage")) return { view: NO_PERMISSION };
  const id = readId(memberId);
  if (id === null) return { view: NOT_FOUND };
  const result = await removeMember(session, id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/members");
  return { ok: true };
}

/** The member cannot enter the company until somebody gives the access back (`status: suspended`). */
export async function suspendMemberAction(memberId: unknown): Promise<MemberState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.member_manage")) return { view: NO_PERMISSION };
  const id = readId(memberId);
  if (id === null) return { view: NOT_FOUND };
  const result = await suspendMember(session, id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/members");
  return { ok: true };
}

/**
 * A suspended member works again (`PUT /organization_member/edit` with `status: active`), whether a person or the plan
 * paused them. They take a seat: a plan with no room answers `402 seats_limit` and the window offers to change it.
 */
export async function reactivateMemberAction(memberId: unknown): Promise<MemberState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.member_manage")) return { view: NO_PERMISSION };
  const id = readId(memberId);
  if (id === null) return { view: NOT_FOUND };
  const result = await reactivateMember(session, id);
  if (!result.ok) return failed(result.error);
  revalidatePath("/org/members");
  return { ok: true };
}

/**
 * Hands the company over to another member. The typed name is checked here too (the dialog is a comfort, this is the
 * closed door). The backend ends the sessions of both people in the company, so the owner who acted is asked to enter
 * again with the new role: the action first tries to enter the company again (a backend that keeps the session lets
 * that work) and otherwise goes to sign in, once, with a notice.
 */
export async function transferOwnershipAction(
  memberId: unknown,
  previousOwnerRole: unknown,
  typedName: unknown,
): Promise<MemberState> {
  const { session, context } = await requireContext();
  const organization = context.organization;
  if (
    organization === null ||
    context.role.systemKey !== "owner" ||
    !can(context, "organization.transfer")
  )
    return { view: NO_PERMISSION };
  if (typeof typedName !== "string" || typedName.trim() !== organization.name.trim())
    return { view: { kind: "refused", issues: [{ field: "name", code: "invalid" }] } };
  const id = readId(memberId);
  const role = previousOwnerRole === null ? null : readRoleCode(previousOwnerRole);
  if (id === null || (previousOwnerRole !== null && role === null)) return { view: NOT_FOUND };
  const result = await transferOwnership(session, id, role);
  if (!result.ok) return failed(result.error);
  const entered = await enterCompany(session, organization.id);
  if (!entered.ok) {
    await clearSessionCookie();
    return redirect("/sign-in?transferred=1");
  }
  revalidatePath("/", "layout");
  return redirect("/org/members");
}
