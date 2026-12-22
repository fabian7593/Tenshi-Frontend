import "server-only";
import { getLocale } from "next-intl/server";
import { z } from "zod";
import { listEnvelope, tenshi, type ApiError, type Result } from "@/lib/tenshi";
import type { SessionData } from "@/lib/session/payload";

const id = z.union([z.string(), z.number()]).nullish();
const auditWire = z.object({
  id: z.union([z.string(), z.number()]),
  created_date: z.string(),
  action: z.string(),
  actor_id: z.string().nullish(),
  actor: z.object({ name: z.string(), email: z.string() }).nullish(),
  about: z.object({ kind: z.string(), name: z.string(), email: z.string().nullish() }).nullish(),
  company: z.string().nullish(),
  role: z.string().nullish(),
  entity: z.string().nullish(),
  entity_id: id,
  // A row with no changes may leave the key out
  changes: z.unknown().optional(),
  ip_address: z.string().nullish(),
  request_id: z.string().nullish(),
});

export interface AuditPerson {
  name: string;
  email: string;
}

export interface AuditRow {
  id: string;
  at: string;
  action: string;
  /** Who did it; `null` when nobody was signed in, or the account no longer exists. */
  actor: AuditPerson | null;
  /** There was an account, and it no longer exists. */
  actorGone: boolean;
  /** On whom or on what: a person carries the email too. */
  about: AuditPerson | null;
  company: string;
  role: string;
  /** Why a sign in failed (`wrong_password`...). */
  reason: string;
  ip: string;
  /** For the technical details only. */
  entity: string;
  entityId: string;
  requestId: string;
  changes: string;
}

const reasonOf = (changes: unknown): string => {
  const reason =
    typeof changes === "object" && changes !== null && "reason" in changes ? changes.reason : null;
  return typeof reason === "string" ? reason : "";
};

/**
 * `GET /audit`, newest first. The search of the table is a person (`person`: a part of the name or of the email), which
 * is what somebody looks for here; the names come in the language of the page.
 */
export async function listAudit(
  session: SessionData,
  { q, ...query }: Record<string, string | number>,
): Promise<Result<{ rows: AuditRow[]; total: number }, ApiError>> {
  const result = await tenshi().request({
    path: "/audit",
    accessToken: session.at,
    query: q === undefined ? query : { ...query, person: q },
    headers: { "accept-language": await getLocale() },
    schema: listEnvelope(auditWire),
  });
  if (!result.ok) return result;
  const rows = result.value.data.map((row): AuditRow => {
    const actor = row.actor ?? null;
    const about = row.about ?? null;
    const same = actor !== null && about?.email === actor.email;
    return {
      id: String(row.id),
      at: row.created_date,
      action: row.action,
      actor,
      actorGone: actor === null && (row.actor_id ?? "") !== "",
      about: about === null || same ? null : { name: about.name, email: about.email ?? "" },
      company: row.company ?? "",
      role: row.role ?? "",
      reason: reasonOf(row.changes),
      ip: row.ip_address ?? "",
      entity: row.entity ?? "",
      entityId: row.entity_id === null || row.entity_id === undefined ? "" : String(row.entity_id),
      requestId: row.request_id ?? "",
      changes:
        row.changes === null || row.changes === undefined
          ? ""
          : JSON.stringify(row.changes, null, 2),
    };
  });
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}
