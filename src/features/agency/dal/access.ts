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
import type { SessionData } from "@/lib/session/payload";
import {
  accessWire,
  enterableWire,
  ruleWire,
  type AgencyAccess,
  type AgencyRule,
  type EnterableClient,
} from "../schemas";

/** What the agency decides about its team (`/organization/agency_rules`), what a person may enter, and the client's decision. */

function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number> } = {},
): Promise<Result<Output<S>, ApiError>> {
  return tenshi().request({ method, path, accessToken: session.at, schema, ...options });
}

const rulesEnvelope = envelope(z.array(ruleWire));

const toRules = (rows: z.infer<typeof ruleWire>[]): AgencyRule[] =>
  rows.map((row) => ({
    agencyRole: row.agency_role,
    clientRole: row.client_role,
    scope: row.scope,
  }));

/** `GET /organization/agency_rules`: for each role of the agency, the role it gets in the spaces and where. */
export async function listRules(session: SessionData): Promise<Result<AgencyRule[], ApiError>> {
  const result = await call(session, "GET", "/organization/agency_rules", rulesEnvelope);
  return result.ok ? { ok: true, value: toRules(result.value.data) } : result;
}

/** `PUT /organization/agency_rules`: sets the rule of one agency role. The sessions of that role in the spaces close. */
export async function setRule(
  session: SessionData,
  rule: AgencyRule,
): Promise<Result<AgencyRule[], ApiError>> {
  const result = await call(session, "PUT", "/organization/agency_rules", rulesEnvelope, {
    body: { agency_role: rule.agencyRole, client_role: rule.clientRole, scope: rule.scope },
  });
  return result.ok ? { ok: true, value: toRules(result.value.data) } : result;
}

/** `DELETE /organization/agency_rules?agency_role=`: that role no longer enters the spaces. */
export async function removeRule(
  session: SessionData,
  agencyRole: string,
): Promise<Result<AgencyRule[], ApiError>> {
  const result = await call(session, "DELETE", "/organization/agency_rules", rulesEnvelope, {
    query: { agency_role: agencyRole },
  });
  return result.ok ? { ok: true, value: toRules(result.value.data) } : result;
}

/** `GET /me/client_workspaces`: the spaces the person may enter through the agencies they belong to. */
export async function listEnterable(
  session: SessionData,
): Promise<Result<EnterableClient[], ApiError>> {
  const result = await call(session, "GET", "/me/client_workspaces", listEnvelope(enterableWire), {
    query: { page: 1, size: 100 },
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data.map((row) => ({
      id: row.id,
      name: row.name,
      status: row.status,
      agencyId: row.agency_id,
      agencyName: row.agency_name,
      paused: row.paused,
    })),
  };
}

const accessEnvelope = envelope(accessWire);

const toAccess = (wire: z.infer<typeof accessWire>): AgencyAccess => ({
  agencyName: wire.agency_name,
  state: wire.state,
  collaboratorRole: wire.collaborator_role,
});

/** `GET /organization/agency_access`: the agency that handed this space over and what it may still do (404: none). */
export async function getAgencyAccess(
  session: SessionData,
): Promise<Result<AgencyAccess, ApiError>> {
  const result = await call(session, "GET", "/organization/agency_access", accessEnvelope);
  return result.ok ? { ok: true, value: toAccess(result.value.data) } : result;
}

/** `PUT /organization/agency_access`: keep the agency as a collaborator with a role (never the owner). */
export async function keepAgency(
  session: SessionData,
  roleCode: string,
): Promise<Result<AgencyAccess, ApiError>> {
  const result = await call(session, "PUT", "/organization/agency_access", accessEnvelope, {
    body: { role_code: roleCode },
  });
  return result.ok ? { ok: true, value: toAccess(result.value.data) } : result;
}

/** `DELETE /organization/agency_access`: the agency leaves the space for good. */
export async function removeAgency(session: SessionData): Promise<Result<true, ApiError>> {
  const result = await call(
    session,
    "DELETE",
    "/organization/agency_access",
    envelope(z.object({ left: z.boolean() })),
  );
  return result.ok ? { ok: true, value: true } : result;
}
