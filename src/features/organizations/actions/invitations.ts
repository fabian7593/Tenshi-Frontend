"use server";

import { revalidatePath } from "next/cache";
import { errorViewOf, type ErrorView } from "@/lib/api-error";
import { can } from "@/lib/session";
import { requireContext } from "@/features/auth/server";
import { addInvitation, resendInvitation, revokeInvitation } from "../dal/invitations";
import { readInvitation } from "../invitations-rules";
import { readId } from "../members-rules";
import type { MemberState } from "../schemas";

const NO_PERMISSION: ErrorView = { kind: "forbidden" };
const NOT_FOUND: ErrorView = { kind: "refused", reason: "not_found" };

const failed = (error: Parameters<typeof errorViewOf>[0]): MemberState => ({
  view: errorViewOf(error),
});

/** What changes with an invitation: its own list, the members' seats meter and the invite button. */
const refreshPages = () => {
  revalidatePath("/org/invitations");
  revalidatePath("/org/members");
};

/**
 * Invites an email with a role (`POST /organization_invitation/add`). The role list of the form is only a comfort: the
 * backend checks that the role is below the person and that the company can give it. Past the plan limit the backend
 * answers `402 seats_limit` and the form shows the text of that code.
 */
export async function inviteAction(
  _previous: MemberState,
  formData: FormData,
): Promise<MemberState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.invite")) return { view: NO_PERMISSION };
  const read = readInvitation(
    formData.get("email"),
    formData.get("role_code"),
    formData.get("send_email"),
  );
  if (!read.ok)
    return { view: { kind: "refused", issues: [{ field: read.field, code: read.code }] } };
  const result = await addInvitation(session, {
    email: read.email,
    roleCode: read.roleCode,
    sendEmail: read.sendEmail,
  });
  if (!result.ok) return failed(result.error);
  refreshPages();
  return { ok: true, delivery: result.value };
}

/** Sends a pending or expired invitation again (`POST /organization_invitation/{id}/resend`): a new link and expiry. */
export async function resendInvitationAction(
  invitationId: unknown,
  sendEmail: unknown,
): Promise<MemberState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.invite")) return { view: NO_PERMISSION };
  const id = readId(invitationId);
  if (id === null) return { view: NOT_FOUND };
  const result = await resendInvitation(session, id, sendEmail !== false);
  if (!result.ok) return failed(result.error);
  refreshPages();
  return { ok: true, delivery: result.value };
}

/** Cancels a pending invitation (`DELETE /organization_invitation/delete`): its link stops working and its seat is free. */
export async function revokeInvitationAction(invitationId: unknown): Promise<MemberState> {
  const { session, context } = await requireContext();
  if (!can(context, "organization.invite")) return { view: NO_PERMISSION };
  const id = readId(invitationId);
  if (id === null) return { view: NOT_FOUND };
  const result = await revokeInvitation(session, id);
  if (!result.ok) return failed(result.error);
  refreshPages();
  return { ok: true };
}
