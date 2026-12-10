import "server-only";
import { z } from "zod";
import { listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";

/** The members of any company, as the platform console reads them (backend 2.1p). Never changed from here. */

const text = z.string().nullish();

const consoleMemberWire = z.object({
  id: z.union([z.number(), z.string()]),
  user_id: z.string(),
  first_name: text,
  last_name: text,
  email: text,
  role_code: z.string(),
  role_name: text,
  status: z.string(),
  suspended_reason: text,
  joined_at: z.string(),
});

/** One member of any company, as the platform reads it (never changed from here). */
export interface ConsoleMemberRow {
  id: string;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  roleCode: string;
  /** The name of the role as that company sees it; `null` when the role no longer exists. */
  roleName: string | null;
  status: "active" | "suspended" | "removed";
  /** Suspended because the plan of the company shrank (it comes back by itself). */
  pausedByPlan: boolean;
  joinedAt: string;
}

const MEMBER_STATUSES = ["active", "suspended", "removed"] as const;

/** The wire of one member as a row: a state the web does not know is shown as removed. */
export function toConsoleMember(wire: z.infer<typeof consoleMemberWire>): ConsoleMemberRow {
  const status = (MEMBER_STATUSES as readonly string[]).includes(wire.status)
    ? (wire.status as ConsoleMemberRow["status"])
    : "removed";
  return {
    id: String(wire.id),
    firstName: wire.first_name ?? null,
    lastName: wire.last_name ?? null,
    email: wire.email ?? null,
    roleCode: wire.role_code,
    roleName: wire.role_name ?? null,
    status,
    pausedByPlan: status === "suspended" && wire.suspended_reason === "plan_limit",
    joinedAt: wire.joined_at,
  };
}

/**
 * `GET /organization/console/{id}/members`: the members of one company, oldest first, paged; `q` searches the names
 * and the email, `status` filters (without it, the active and the suspended). Only the platform reads it.
 */
export async function listConsoleMembers(
  session: SessionData,
  id: string,
  query: Record<string, string | number>,
): Promise<Result<{ rows: ConsoleMemberRow[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    method: "GET",
    path: `/organization/console/${encodeURIComponent(id)}/members`,
    accessToken: session.at,
    headers: await languageHeader(),
    schema: listEnvelope(consoleMemberWire),
    query,
  });
  if (!result.ok) return result;
  const rows = result.value.data.map(toConsoleMember);
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}
