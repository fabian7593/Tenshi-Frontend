import "server-only";
import { z } from "zod";
import {
  envelope,
  listEnvelope,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import {
  INVITATION_STATUSES,
  type InvitationDelivery,
  type InvitationRow,
} from "../invitations-rules";

/** The invitations that the company sends (backend 2.1j). Needs `organization.invite`. */

const text = z.string().nullish();

/** `invited_by_name` is not in the contract of 2.1j (only the id of who invited): read when the backend adds it. */
const invitationWire = z.object({
  id: z.union([z.number(), z.string()]),
  email: z.string(),
  role_code: z.string(),
  status: z.enum(INVITATION_STATUSES),
  expires_at: z.string(),
  can_resend: z.boolean(),
  invited_by: text,
  invited_by_name: text,
  created_date: z.string(),
});

const deliveryWire = invitationWire.extend({
  accept_url: z.url(),
  email_sent: z.boolean(),
});

const anyData = envelope(z.unknown());

function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
    headers?: Record<string, string>;
  } = {},
): Promise<Result<Output<S>, ApiError>> {
  return tenshi().request({ method, path, accessToken: session.at, schema, ...options });
}

const toRow = (wire: z.infer<typeof invitationWire>): InvitationRow => ({
  id: String(wire.id),
  email: wire.email,
  roleCode: wire.role_code,
  status: wire.status,
  expiresAt: wire.expires_at,
  invitedBy: wire.invited_by ?? null,
  invitedByName: wire.invited_by_name ?? null,
  createdDate: wire.created_date,
  canResend: wire.can_resend,
});

const toDelivery = (wire: z.infer<typeof deliveryWire>): InvitationDelivery => ({
  invitation: toRow(wire),
  acceptUrl: wire.accept_url,
  emailSent: wire.email_sent,
});

/** `GET /organization_invitation/get_all` with the list conventions (`page`, `size`, `sort`, `order`, `q`, `status`). */
export async function listInvitations(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: InvitationRow[]; total: number }, ApiError>> {
  const result = await call(
    session,
    "GET",
    "/organization_invitation/get_all",
    listEnvelope(invitationWire),
    { query },
  );
  if (!result.ok) return result;
  return {
    ok: true,
    value: {
      rows: result.value.data.map(toRow),
      total: result.value.pagination?.total ?? result.value.data.length,
    },
  };
}

/** How many invitations wait for an answer: they hold a seat each. Only the number is read (one row asked). */
export async function countPending(session: SessionData): Promise<number | null> {
  const result = await listInvitations(session, { page: 1, size: 1, status: "pending" });
  return result.ok ? result.value.total : null;
}

/**
 * `POST /organization_invitation/add`: the answer carries the link, shown only now. The email goes in the language of who
 * invites, because the invited person may have no account yet.
 */
export async function addInvitation(
  session: SessionData,
  input: { email: string; roleCode: string; sendEmail: boolean },
): Promise<Result<InvitationDelivery, ApiError>> {
  const result = await call(
    session,
    "POST",
    "/organization_invitation/add",
    envelope(deliveryWire),
    {
      body: { email: input.email, role_code: input.roleCode, send_email: input.sendEmail },
      headers: await languageHeader(),
    },
  );
  return result.ok ? { ok: true, value: toDelivery(result.value.data) } : result;
}

/** `POST /organization_invitation/{id}/resend`: a new link (the old one stops working) and a new expiry. */
export async function resendInvitation(
  session: SessionData,
  invitationId: string,
  sendEmail: boolean,
): Promise<Result<InvitationDelivery, ApiError>> {
  const result = await call(
    session,
    "POST",
    `/organization_invitation/${encodeURIComponent(invitationId)}/resend`,
    envelope(deliveryWire),
    { body: { send_email: sendEmail }, headers: await languageHeader() },
  );
  return result.ok ? { ok: true, value: toDelivery(result.value.data) } : result;
}

/** `DELETE /organization_invitation/delete?id=`: cancels a pending invitation and frees its seat. */
export async function revokeInvitation(
  session: SessionData,
  invitationId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", "/organization_invitation/delete", anyData, {
    query: { id: invitationId },
  });
  return result.ok ? { ok: true, value: true } : result;
}
