import "server-only";
import { z } from "zod";
import { listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const auditWire = z.object({
  id: z.union([z.string(), z.number()]),
  created_date: z.string(),
  action: z.string(),
  actor_id: z.string().nullish(),
  entity: z.string().nullish(),
  entity_id: z.union([z.string(), z.number()]).nullish(),
  is_security: z.boolean().nullish(),
  ip_address: z.string().nullish(),
  request_id: z.string().nullish(),
});

export interface AuditRow {
  id: string;
  at: string;
  action: string;
  actor: string;
  entity: string;
  entityId: string;
  security: boolean;
  ip: string;
}

/** `GET /audit` with the list conventions and the filters of the log (`security`, `entity`, `action`, `from`, `to`). */
export async function listAudit(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: AuditRow[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/audit",
    accessToken: session.at,
    query,
    schema: listEnvelope(auditWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map((row) => ({
    id: String(row.id),
    at: row.created_date,
    action: row.action,
    actor: row.actor_id ?? "",
    entity: row.entity ?? "",
    entityId: row.entity_id === null || row.entity_id === undefined ? "" : String(row.entity_id),
    security: row.is_security === true,
    ip: row.ip_address ?? "",
  }));
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}
