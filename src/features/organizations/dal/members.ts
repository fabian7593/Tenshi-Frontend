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
import type { MemberRow, RoleOption } from "../members-rules";

/** The people of the company (backend 2.1j): the members, their roles, and the changes only an owner or a manager makes. */

const text = z.string().nullable();

/** A member row as `/organization_member/get_all` sends it (contract 2.1j, with the names and the email of the account). */
const memberWire = z.object({
  id: z.union([z.number(), z.string()]),
  user_id: z.string(),
  first_name: text,
  last_name: text,
  email: text,
  role_code: z.string(),
  status: z.string(),
  /** 2.1p: `plan_limit` = paused because the plan shrank (comes back by itself); null = a person suspended it. */
  suspended_reason: z.string().nullish(),
  created_date: z.string(),
});

const roleWire = z.object({
  code: z.string(),
  name: z.string(),
  level: z.number(),
  assignable: z.boolean(),
});

const anyData = envelope(z.unknown());

/** Every call says the language of the page: the names of the roles Tenshi ships come in it. */
async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number | boolean | undefined> } = {},
): Promise<Result<Output<S>, ApiError>> {
  const headers = await languageHeader();
  return tenshi().request({ method, path, accessToken: session.at, schema, headers, ...options });
}

/** A member who works in the company: a removed one never comes without `?status=removed`, and the web never asks. */
function toRow(wire: z.infer<typeof memberWire>): MemberRow | null {
  if (wire.status !== "active" && wire.status !== "suspended") return null;
  return {
    id: String(wire.id),
    userId: wire.user_id,
    roleCode: wire.role_code,
    status: wire.status,
    pausedByPlan: wire.status === "suspended" && wire.suspended_reason === "plan_limit",
    firstName: wire.first_name,
    lastName: wire.last_name,
    email: wire.email,
    since: wire.created_date,
  };
}

/**
 * `GET /organization_member/get_all`: one page, searched (`q`), sorted and filtered (`role_code`) by the backend. Without
 * `status` it lists the active and the suspended, and `total` counts only them. Needs `organization.member_read`.
 */
export async function listMembers(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: MemberRow[]; total: number }, ApiError>> {
  const result = await call(
    session,
    "GET",
    "/organization_member/get_all",
    listEnvelope(memberWire),
    { query },
  );
  if (!result.ok) return result;
  const rows = result.value.data.flatMap((wire) => toRow(wire) ?? []);
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}

/**
 * `GET /organization_role/get_all`: the roles of the company below the person's level, and the person's own. A role at
 * their level or above is not in the answer, and that is how the web knows not to name it.
 */
export async function listRoles(session: SessionData): Promise<Result<RoleOption[], ApiError>> {
  const result = await call(
    session,
    "GET",
    "/organization_role/get_all",
    envelope(z.array(roleWire)),
  );
  if (!result.ok) return result;
  return { ok: true, value: result.value.data };
}

/** `PUT /organization_member/edit?id=`: the member's role changes and their sessions in the company end. */
export async function changeMemberRole(
  session: SessionData,
  memberId: string,
  roleCode: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "PUT", "/organization_member/edit", anyData, {
    query: { id: memberId },
    body: { role_code: roleCode },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/**
 * `PUT /organization_member/edit?id=` with `status: active`: a suspended member (by a person or by the plan) works again.
 * It takes a seat, so it follows the seat rule: `402 seats_limit` when the plan has no room.
 */
export async function reactivateMember(
  session: SessionData,
  memberId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "PUT", "/organization_member/edit", anyData, {
    query: { id: memberId },
    body: { status: "active" },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/**
 * `PUT /organization_member/edit?id=` with `status: suspended`: the member cannot enter the company until somebody gives
 * the access back. Their sessions in it end and their seat is free; their role and their work stay.
 */
export async function suspendMember(
  session: SessionData,
  memberId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "PUT", "/organization_member/edit", anyData, {
    query: { id: memberId },
    body: { status: "suspended" },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `DELETE /organization_member/delete?id=`: the member is removed (the row stays as `removed`). */
export async function removeMember(
  session: SessionData,
  memberId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", "/organization_member/delete", anyData, {
    query: { id: memberId },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/**
 * `POST /organization_member/{id}/transfer_ownership`: the member becomes the owner and the owner keeps
 * `previousOwnerRole`; without one the backend picks (the administrator role if the company has it, else member).
 */
export async function transferOwnership(
  session: SessionData,
  memberId: string,
  previousOwnerRole: string | null,
): Promise<Result<true, ApiError>> {
  const result = await call(
    session,
    "POST",
    `/organization_member/${encodeURIComponent(memberId)}/transfer_ownership`,
    anyData,
    { body: previousOwnerRole === null ? {} : { previous_owner_role: previousOwnerRole } },
  );
  return result.ok ? { ok: true, value: true } : result;
}
