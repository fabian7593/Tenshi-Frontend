import "server-only";
import { z } from "zod";
import { envelope, tenshi, type ApiError, type HttpMethod, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";

/** The calls of one company (backend 2.1j): create, rename, close (preview, schedule, undo) and leave. */

const anyData = envelope(z.unknown());

const createdSchema = envelope(z.object({ id: z.union([z.string(), z.number()]) }));

const previewSchema = envelope(
  z.object({
    closing: z.string(),
    closes_at: z.string().nullish(),
    credits_lost: z.number().nullish(),
    members_losing_access: z.number().nullish(),
    already_scheduled: z.boolean().nullish(),
  }),
);

const closedSchema = envelope(
  z.object({
    status: z.string(),
    closes_at: z.string().nullish(),
  }),
);

async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string> } = {},
) {
  return tenshi().request({
    method,
    path,
    accessToken: session.at,
    // The role of an invitation comes named in the language of the page
    headers: await languageHeader(),
    body: options.body,
    query: options.query,
    schema,
  });
}

/** `POST /organization/add`: the person becomes the owner of the new company. */
export async function addCompany(
  session: SessionData,
  name: string,
): Promise<Result<{ id: string }, ApiError>> {
  const result = await call(session, "POST", "/organization/add", createdSchema, {
    body: { name },
  });
  if (!result.ok) return result;
  return { ok: true, value: { id: String(result.value.data.id) } };
}

/**
 * `PUT /organization/edit`: renames the company the session works in, or (with `id`) another one: only the platform may
 * rename another company; for anyone else the backend answers 404.
 */
export async function renameCompany(
  session: SessionData,
  name: string,
  id?: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "PUT", "/organization/edit", anyData, {
    body: { name },
    ...(id === undefined ? {} : { query: { id } }),
  });
  return result.ok ? { ok: true, value: true } : result;
}

export interface ClosePreview {
  /** `now` or `at_period_end` */
  closing: string;
  closesAt: string | null;
  creditsLost: number | null;
  membersLosingAccess: number;
  alreadyScheduled: boolean;
}

/** `GET /organization/close_preview`: what closing would do (changes nothing). */
export async function previewClose(
  session: SessionData,
  organizationId: string,
): Promise<Result<ClosePreview, ApiError>> {
  const result = await call(session, "GET", "/organization/close_preview", previewSchema, {
    query: { id: organizationId },
  });
  if (!result.ok) return result;
  const data = result.value.data;
  return {
    ok: true,
    value: {
      closing: data.closing,
      closesAt: data.closes_at ?? null,
      creditsLost: data.credits_lost ?? null,
      membersLosingAccess: data.members_losing_access ?? 0,
      alreadyScheduled: data.already_scheduled === true,
    },
  };
}

export interface CloseResult {
  /** `closing_scheduled` or `closed` */
  status: string;
  closesAt: string | null;
}

/** `DELETE /organization/delete`: closes on the last paid day, or at once without a paid period. */
export async function closeCompany(
  session: SessionData,
  organizationId: string,
): Promise<Result<CloseResult, ApiError>> {
  const result = await call(session, "DELETE", "/organization/delete", closedSchema, {
    query: { id: organizationId },
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: { status: result.value.data.status, closesAt: result.value.data.closes_at ?? null },
  };
}

/** `POST /organization/close_undo`: cancels a scheduled closing. */
export async function undoClose(
  session: SessionData,
  organizationId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", "/organization/close_undo", anyData, {
    query: { id: organizationId },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `POST /me/organization/leave`: the person leaves the company they work in. */
export async function leaveCompany(
  session: SessionData,
  organizationId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", "/me/organization/leave", anyData, {
    body: { organization_id: organizationId },
  });
  return result.ok ? { ok: true, value: true } : result;
}

const acceptedSchema = envelope(z.object({ organization_id: z.union([z.string(), z.number()]) }));

/** `POST /organization_invitation/accept`: the person joins with the token of an invitation. */
export async function acceptInvitation(
  session: SessionData,
  token: string,
): Promise<Result<{ organizationId: string }, ApiError>> {
  const result = await call(session, "POST", "/organization_invitation/accept", acceptedSchema, {
    body: { token },
  });
  if (!result.ok) return result;
  return { ok: true, value: { organizationId: String(result.value.data.organization_id) } };
}

const myInvitationsSchema = envelope(
  z.array(
    z.object({
      id: z.union([z.string(), z.number()]),
      organization_id: z.union([z.string(), z.number()]),
      organization_name: z.string(),
      role_code: z.string().nullish(),
      role_name: z.string().nullish(),
      invited_by_name: z.string().nullish(),
      expires_at: z.string().nullish(),
    }),
  ),
);

/** One invitation waiting for the account (never carries the token). */
export interface MyInvitation {
  id: string;
  organizationName: string;
  /** The role it gives: its name, or its code when the company gave it no name. */
  roleLabel: string;
  invitedBy: string | null;
  expiresAt: string | null;
}

/**
 * `GET /me/invitations`: the pending invitations to the email of the account. The backend answers an empty list when
 * the email is not proven, so an empty list is also the answer to a failure: the token of the email still works.
 * `onlyOf`: the ones of that company alone (what a person sees at its own domain).
 */
export async function listMyInvitations(
  session: SessionData,
  onlyOf: string | null = null,
): Promise<MyInvitation[]> {
  const result = await call(session, "GET", "/me/invitations", myInvitationsSchema);
  if (!result.ok) return [];
  const rows = result.value.data.filter(
    (item) => onlyOf === null || String(item.organization_id) === onlyOf,
  );
  return rows.map((item) => ({
    id: String(item.id),
    organizationName: item.organization_name,
    roleLabel: item.role_name ?? item.role_code ?? "",
    invitedBy: item.invited_by_name ?? null,
    expiresAt: item.expires_at ?? null,
  }));
}

/** `POST /me/invitations/{id}/accept`: joins with an invitation of the list, without its token. */
export async function acceptMyInvitation(
  session: SessionData,
  invitationId: string,
): Promise<Result<{ organizationId: string }, ApiError>> {
  const result = await call(
    session,
    "POST",
    `/me/invitations/${encodeURIComponent(invitationId)}/accept`,
    acceptedSchema,
  );
  if (!result.ok) return result;
  return { ok: true, value: { organizationId: String(result.value.data.organization_id) } };
}
