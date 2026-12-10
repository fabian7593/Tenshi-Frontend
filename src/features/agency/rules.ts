import { can, type SessionContext } from "@/lib/session/context";
import type { SaasFlags } from "@/lib/capabilities";
import { WORKSPACE_ID, type ClientRow, type ClientTotals } from "./schemas";
import type { TeamRole } from "./dal/team";

/**
 * The spaces that really work: `by_status.active` counts the stored state, and a paused space keeps `active` there (the
 * pause is a flag of its own), so the card of "Active" takes the paused ones out, as the table shows them.
 */
export const workingClients = (totals: Pick<ClientTotals, "byStatus" | "paused">): number =>
  Math.max(0, (totals.byStatus.active ?? 0) - totals.paused);

/** A workspace id from the address, or `null` when it is not one (the page then answers 404). */
export const readWorkspaceId = (raw: string): string | null =>
  WORKSPACE_ID.test(raw) ? raw : null;

/**
 * The company may run client spaces: the app has them on, the company is not itself a client space of someone, and the
 * person holds the right to see them. The backend calls a company an agency only once it has its first client
 * (`kind: agency`), so a company with none yet is `standard` and must still be able to create the first one; a client
 * space answers 404 on these routes, which the pages turn into their own 404 (and the menu probe into no tab).
 */
export const isAgency = (context: SessionContext, saas: Pick<SaasFlags, "subAccounts">): boolean =>
  saas.subAccounts &&
  context.organization !== null &&
  context.organization.kind !== "client" &&
  can(context, "organization.client_read");

/**
 * A person of an agency is working inside a space of a client: the strip "You are in {client}, of {agency}" shows.
 * It is the only place a client space names the agency, and only for the agency's own people (`agency_access` is null
 * for everybody else, so the people of the client never learn there is an agency).
 */
export function agencyStrip(
  context: SessionContext,
): { clientName: string; agencyId: string; agencyName: string } | null {
  const organization = context.organization;
  if (organization === null || organization.kind !== "client" || context.agencyAccess === null)
    return null;
  return {
    clientName: organization.name,
    agencyId: context.agencyAccess.agencyId,
    agencyName: context.agencyAccess.agencyName,
  };
}

/** The backend answered 404 on a route of the agency: this company is a client space (or the switch is off). */
export const isMissing = (error: { kind: string; status?: number | null }): boolean =>
  error.kind === "http" && error.status === 404;

export interface ClientFilters {
  q: string;
  status: string | undefined;
  transferred: string | undefined;
}

/** The state a filter of the list matches: `paused` is its own choice, so "Active" means active and not paused. */
const statusOf = (row: ClientRow): string =>
  row.paused && row.status === "active" ? "paused" : row.status;

/** The search of the list: name, state and handed over or not. The backend has no search yet, so the page is filtered here. */
export function filterClients(rows: readonly ClientRow[], filters: ClientFilters): ClientRow[] {
  const needle = filters.q.trim().toLowerCase();
  return rows.filter(
    (row) =>
      (needle === "" || row.name.toLowerCase().includes(needle)) &&
      (filters.status === undefined || statusOf(row) === filters.status) &&
      (filters.transferred === undefined || String(row.transferred) === filters.transferred),
  );
}

/** The typed name must be the exact name of the space (the comparison ignores only the spaces at both ends). */
export const confirmsName = (typed: string, name: string): boolean =>
  name.trim() !== "" && typed.trim() === name.trim();

/** The roles of the agency a rule may be made for: below the person, and their own when they are the owner. */
export function agencyRoleOptions(
  roles: readonly TeamRole[],
  actor: { level: number; owner: boolean },
): TeamRole[] {
  return roles
    .filter((role) => role.level < actor.level || (actor.owner && role.level === actor.level))
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
}

/** The roles a rule may give inside the spaces: ones that can be given, strictly below the person, never the owner. */
export function clientRoleOptions(
  roles: readonly TeamRole[],
  actor: { level: number },
): TeamRole[] {
  return roles
    .filter((role) => role.assignable && role.level < actor.level)
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
}

/** The roles the client may leave the agency as: given by the company, never the owner. */
export const collaboratorRoleOptions = (
  roles: readonly TeamRole[],
  actor: { level: number },
): TeamRole[] => clientRoleOptions(roles, actor);

/** The page of the people to assign: the agency members not assigned yet and below the person. */
export function assignable<T extends { userId: string; roleCode: string }>(
  team: readonly T[],
  assigned: readonly { userId: string }[],
  roles: readonly TeamRole[],
  actor: { level: number },
): T[] {
  const taken = new Set(assigned.map((item) => item.userId));
  const levels = new Map(roles.map((role) => [role.code, role.level]));
  return team.filter(
    (member) =>
      !taken.has(member.userId) && (levels.get(member.roleCode) ?? Infinity) < actor.level,
  );
}

export const CLIENT_TABLE = {
  sorts: [] as readonly string[],
  filters: ["status", "transferred"] as readonly string[],
  defaultSize: 25,
};
