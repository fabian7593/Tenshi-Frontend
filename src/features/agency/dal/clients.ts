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
  assignmentWire,
  overviewWire,
  possibleOwnerWire,
  workspaceWire,
  type Assignment,
  type ClientRow,
  type ClientTotals,
  type PossibleOwner,
} from "../schemas";

/** The calls of the agency about its client spaces (`/organization/clients...`). */

/** Every call says the language of the page: the plans of the spaces come named in it. */
async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number> } = {},
): Promise<Result<Output<S>, ApiError>> {
  const headers = await languageHeader();
  return tenshi().request({ method, path, accessToken: session.at, schema, headers, ...options });
}

const overviewEnvelope = envelope(overviewWire).extend({
  pagination: z.object({ total: z.number() }).nullish(),
});

/**
 * `GET /organization/clients/overview`: the numbers over every space (cards by status and plan) and one page of the
 * spaces with their members, plan and whether the agency covers them. The backend has no search: to look for a space the
 * web reads them all (`loadEveryClient`).
 */
export async function loadClients(
  session: SessionData,
  query: { page: number; size: number },
): Promise<Result<{ totals: ClientTotals; rows: ClientRow[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/organization/clients/overview", overviewEnvelope, {
    query,
  });
  if (!result.ok) return result;
  const { totals, items } = result.value.data;
  return {
    ok: true,
    value: {
      totals: {
        clients: totals.clients,
        members: totals.members,
        byStatus: totals.by_status,
        byPlan: totals.by_plan.map((item) => ({
          code: item.plan_code,
          name: item.plan_name ?? null,
          count: item.count,
        })),
      },
      rows: items.map((item) => ({
        id: item.id,
        name: item.name,
        status: item.status,
        transferred: item.transferred,
        covered: item.covered_by_agency,
        members: item.members,
        planName: item.plan.name,
        planCode: item.plan.code,
        paused: item.paused,
        pausedReason: item.paused ? (item.paused_reason ?? "manual") : null,
        createdAt: item.created_date,
      })),
      total: result.value.pagination?.total ?? items.length,
    },
  };
}

/** The spaces the backend sends in one answer, at most. */
const PAGE = 200;

/** Every space of the agency, for a search or a filter: the one that is looked for may be in any page of the list. */
export async function loadEveryClient(session: SessionData): ReturnType<typeof loadClients> {
  const first = await loadClients(session, { page: 1, size: PAGE });
  if (!first.ok) return first;
  const pages = Math.ceil(first.value.total / PAGE);
  const rows = [...first.value.rows];
  for (let page = 2; page <= pages; page += 1) {
    const next = await loadClients(session, { page, size: PAGE });
    if (!next.ok) return next;
    rows.push(...next.value.rows);
  }
  return { ok: true, value: { ...first.value, rows } };
}

/** `POST /organization/clients`: a new space, with its name only. Answers `402 client_workspaces_limit` at the limit. */
export async function createClient(
  session: SessionData,
  name: string,
): Promise<Result<{ id: string }, ApiError>> {
  const result = await call(session, "POST", "/organization/clients", envelope(workspaceWire), {
    body: { name },
  });
  return result.ok ? { ok: true, value: { id: result.value.data.id } } : result;
}

const assignmentsEnvelope = listEnvelope(assignmentWire);

const toAssignment = (wire: z.infer<typeof assignmentWire>): Assignment => ({
  userId: wire.user_id,
  name: [wire.first_name, wire.last_name].filter((part) => (part ?? "") !== "").join(" "),
  email: wire.email,
  assignedBy: wire.assigned_by,
});

const base = (id: string) => `/organization/clients/${encodeURIComponent(id)}`;

/** `GET /organization/clients/{id}/assignments`: the people of the agency assigned to one space. */
export async function listAssignments(
  session: SessionData,
  id: string,
): Promise<Result<Assignment[], ApiError>> {
  const result = await call(session, "GET", `${base(id)}/assignments`, assignmentsEnvelope, {
    query: { page: 1, size: 200 },
  });
  return result.ok ? { ok: true, value: result.value.data.map(toAssignment) } : result;
}

/** `POST /organization/clients/{id}/assignments`: assigns a member of the agency to the space. */
export async function addAssignment(
  session: SessionData,
  id: string,
  userId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", `${base(id)}/assignments`, assignmentsEnvelope, {
    body: { user_id: userId },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `DELETE /organization/clients/{id}/assignments?user_id=`: the person's access to that space ends at once. */
export async function removeAssignment(
  session: SessionData,
  id: string,
  userId: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", `${base(id)}/assignments`, assignmentsEnvelope, {
    query: { user_id: userId },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/**
 * `POST /organization/clients/{id}/pause`: nobody enters the space (every session inside ends), it stops counting
 * against the plan of the agency, and nothing is deleted. `409 workspace_paused` when it is paused already.
 */
export async function pauseClient(
  session: SessionData,
  id: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", `${base(id)}/pause`, envelope(workspaceWire));
  return result.ok ? { ok: true, value: true } : result;
}

/**
 * `POST /organization/clients/{id}/resume`: the space works again. It needs a free client space in the plan of the
 * agency: `402 client_workspaces_limit` otherwise (pause another one, or move to a plan with more).
 */
export async function resumeClient(
  session: SessionData,
  id: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", `${base(id)}/resume`, envelope(workspaceWire));
  return result.ok ? { ok: true, value: true } : result;
}

const closedWire = z.object({ status: z.string(), closes_at: z.string().nullish() });

/**
 * `DELETE /organization/delete?id=` of a PAUSED space: the agency closes it from outside (nobody can enter a paused
 * space). Nothing is deleted. Any other space of someone else answers `404`.
 */
export async function closeClient(
  session: SessionData,
  id: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", "/organization/delete", envelope(closedWire), {
    query: { id },
  });
  return result.ok ? { ok: true, value: true } : result;
}

const possibleOwnersEnvelope = listEnvelope(possibleOwnerWire);

/** `GET /organization/clients/{id}/possible_owners`: the people of the client the space can be handed over to. */
export async function listPossibleOwners(
  session: SessionData,
  id: string,
): Promise<Result<PossibleOwner[], ApiError>> {
  const result = await call(session, "GET", `${base(id)}/possible_owners`, possibleOwnersEnvelope, {
    query: { page: 1, size: 200 },
  });
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data.map((wire) => ({
      userId: wire.user_id,
      name: [wire.first_name, wire.last_name].filter((part) => (part ?? "") !== "").join(" "),
      email: wire.email,
    })),
  };
}

/**
 * `POST /organization/clients/{id}/transfer`: the person becomes the owner of the space and the agency loses its
 * access. The person is one of `listPossibleOwners`; `confirm` is the exact name of the space.
 */
export async function transferClient(
  session: SessionData,
  id: string,
  userId: string,
  confirm: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", `${base(id)}/transfer`, envelope(workspaceWire), {
    body: { user_id: userId, confirm },
  });
  return result.ok ? { ok: true, value: true } : result;
}
