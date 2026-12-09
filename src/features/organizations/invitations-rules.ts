import type { TableSpec } from "@/lib/table";
import { isEmail } from "@/lib/validation";
import { readRoleCode } from "./members-rules";

/** The invitations that the company sends (spec 100, section 4.2; backend 2.1j). Types and rules, no network. */

export const INVITATION_STATUSES = ["pending", "accepted", "expired", "canceled"] as const;
export type InvitationStatus = (typeof INVITATION_STATUSES)[number];

export interface InvitationRow {
  id: string;
  email: string;
  roleCode: string;
  status: InvitationStatus;
  expiresAt: string;
  /** The id of the person who invited; `invitedByName` is there only when the backend sends it. */
  invitedBy: string | null;
  invitedByName: string | null;
  createdDate: string;
  /** True for a pending or an expired invitation: the backend can send it again. */
  canResend: boolean;
}

/** What creating or resending an invitation answers: the link is shown once, and only to who holds `organization.invite`. */
export interface InvitationDelivery {
  invitation: InvitationRow;
  acceptUrl: string;
  emailSent: boolean;
}

export const INVITATIONS_TABLE: TableSpec = {
  sorts: ["email", "role_code", "status", "expires_at", "created_date"],
  filters: ["status"],
  defaultSort: { sort: "created_date", order: "desc" },
};

/** A pending invitation can be canceled; the others are history. */
export const canRevoke = (row: Pick<InvitationRow, "status">): boolean => row.status === "pending";

/** The backend says it (`can_resend`): a pending or an expired invitation. */
export const canResend = (row: Pick<InvitationRow, "canResend">): boolean => row.canResend;

/** The two ways to invite: the server sends the email, or only a link is made for the person who invites to share. */
export const INVITE_BY_EMAIL = "email";
export const INVITE_BY_LINK = "link";
export type InviteDeliveryMode = typeof INVITE_BY_EMAIL | typeof INVITE_BY_LINK;

/**
 * What the invitation form reads from its fields (the email in one place with the rest of the web, `isEmail`). The
 * check is a comfort for the form; the backend has the last word.
 */
export function readInvitation(
  email: FormDataEntryValue | null,
  role: FormDataEntryValue | null,
  delivery: FormDataEntryValue | null,
):
  | { ok: true; email: string; roleCode: string; sendEmail: boolean }
  | { ok: false; field: "email" | "role_code"; code: "required" | "invalid" } {
  const address = typeof email === "string" ? email.trim() : "";
  if (address === "") return { ok: false, field: "email", code: "required" };
  if (!isEmail(address)) return { ok: false, field: "email", code: "invalid" };
  if (typeof role !== "string" || role === "")
    return { ok: false, field: "role_code", code: "required" };
  // A role code is a short word, never free text (the same check as the member actions)
  if (readRoleCode(role) === null) return { ok: false, field: "role_code", code: "invalid" };
  // "By email" is the default: only an explicit "link" keeps the email from going out
  return { ok: true, email: address, roleCode: role, sendEmail: delivery !== INVITE_BY_LINK };
}
