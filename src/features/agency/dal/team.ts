import "server-only";
import { z } from "zod";
import { envelope, listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import { loadClients } from "./clients";
import type { ClientRow } from "../schemas";

/** The agency's own people and roles, as far as the agency screens need them (who to assign, which role to map). */

const memberWire = z.object({
  user_id: z.string(),
  first_name: z.string().nullable(),
  last_name: z.string().nullable(),
  email: z.string().nullable(),
  role_code: z.string(),
  status: z.string(),
});

const roleWire = z.object({
  code: z.string(),
  name: z.string(),
  level: z.number(),
  assignable: z.boolean(),
});

export interface TeamMember {
  userId: string;
  name: string;
  email: string | null;
  roleCode: string;
}

export interface TeamRole {
  code: string;
  name: string;
  level: number;
  assignable: boolean;
}

/** `GET /organization_member/get_all`: the active people of the agency (one page of up to 200). */
export async function listTeam(session: SessionData): Promise<Result<TeamMember[], ApiError>> {
  const result = await tenshi().request({
    path: "/organization_member/get_all",
    accessToken: session.at,
    query: { page: 1, size: 200 },
    schema: listEnvelope(memberWire),
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data
      .filter((row) => row.status === "active")
      .map((row) => ({
        userId: row.user_id,
        name:
          [row.first_name, row.last_name].filter((part) => (part ?? "") !== "").join(" ") ||
          (row.email ?? ""),
        email: row.email,
        roleCode: row.role_code,
      })),
  };
}

/** `GET /organization_role/get_all`: the roles of the agency below the person's level, and their own. */
export async function listTeamRoles(session: SessionData): Promise<Result<TeamRole[], ApiError>> {
  const result = await tenshi().request({
    path: "/organization_role/get_all",
    accessToken: session.at,
    headers: await languageHeader(),
    schema: envelope(z.array(roleWire)),
  });
  return result.ok ? { ok: true, value: result.value.data } : result;
}

/** One space of the agency by id: the screens of one space go through the overview (it has no `GET` by id). */
export async function findClient(
  session: SessionData,
  id: string,
): Promise<Result<ClientRow | null, ApiError>> {
  for (let page = 1; page <= 20; page += 1) {
    const result = await loadClients(session, { page, size: 100 });
    if (!result.ok) return result;
    const found = result.value.rows.find((row) => row.id === id);
    if (found !== undefined) return { ok: true, value: found };
    if (page * 100 >= result.value.total) break;
  }
  return { ok: true, value: null };
}
