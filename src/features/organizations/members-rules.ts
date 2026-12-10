import { can, type SessionContext } from "@/lib/session/context";
import type { TableSpec, TableState } from "@/lib/table";
import { canManageRoles } from "./roles-rules";

/**
 * The rules of the Members and Invitations screens, in plain functions (no React, no network), so each one has a test.
 * They only decide what to SHOW: the backend checks every action again and its answer is the last word.
 */

/** A role of the company that the person may see: the ones below their level, and their own (`/organization_role/get_all`). */
export interface RoleOption {
  code: string;
  name: string;
  level: number;
  /** The company can give it to members and in invitations. */
  assignable: boolean;
}

/** One member of the company. The names and the email come from the account: all `null` when it was deleted. */
export interface MemberRow {
  /** The id of the membership (the one the backend takes in `?id=`). */
  id: string;
  userId: string;
  roleCode: string;
  status: "active" | "suspended";
  /**
   * Suspended because the plan of the company shrank (`suspended_reason: plan_limit`): it does not take a seat and comes
   * back by itself when the plan grows. A member suspended by a person has `false`.
   */
  pausedByPlan: boolean;
  firstName: string | null;
  lastName: string | null;
  email: string | null;
  /** ISO date: when the person joined. */
  since: string;
}

export const MEMBERS_TABLE: TableSpec = {
  sorts: ["name", "email", "created_date"],
  filters: ["role_code"],
  defaultSort: { sort: "name", order: "asc" },
};

/**
 * The roles that a person may give in this company: the company can give them (`assignable`) and they are strictly
 * below the person. The highest comes first. Used by the role select, the invitation form and the ownership transfer.
 */
export function offeredRoles(roles: readonly RoleOption[], actorLevel: number): RoleOption[] {
  return roles
    .filter((role) => role.assignable && role.level < actorLevel)
    .sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));
}

/** The name of a role the person can see, or `null` (a role at their level or above is never named). */
export function visibleRoleName(roles: readonly RoleOption[], code: string): string | null {
  return roles.find((role) => role.code === code)?.name ?? null;
}

/** Whether the row is the person who looks at the list. */
export const isSelf = (row: Pick<MemberRow, "userId">, context: SessionContext): boolean =>
  row.userId === context.user.id;

/**
 * May the person change the role of this member or remove them? Only with `organization.member_manage`, never on
 * themselves (for that there is "Leave the company"), and only on someone whose role is below theirs: a role that the
 * list does not show is at their level or above, so it stays out of reach.
 */
export function canManageMember(
  row: MemberRow,
  roles: readonly RoleOption[],
  context: SessionContext,
): boolean {
  if (!can(context, "organization.member_manage")) return false;
  if (isSelf(row, context)) return false;
  const role = roles.find((item) => item.code === row.roleCode);
  return role !== undefined && role.level < context.role.level;
}

/**
 * Ownership is handed over by the owner (`organization.transfer`, and the role has the system key `owner`) to another
 * member who works in the company. It is never offered to anyone else.
 */
export function canTransferTo(row: MemberRow, context: SessionContext): boolean {
  return (
    can(context, "organization.transfer") &&
    context.role.systemKey === "owner" &&
    row.status === "active" &&
    !isSelf(row, context)
  );
}

/**
 * Which tabs of the company area this person gets. The settings tab is for everyone in a company (to leave it). The
 * roles tab needs `organization.role_manage` and an app where each company edits its roles (`customRoles`).
 */
export function orgTabs(
  context: SessionContext,
  customRoles: boolean,
): { members: boolean; invitations: boolean; roles: boolean; settings: boolean } {
  const inCompany = context.tenancy === "multi" && context.organization !== null;
  return {
    members: inCompany && can(context, "organization.member_read"),
    invitations: inCompany && can(context, "organization.invite"),
    roles: canManageRoles(context, customRoles),
    settings: inCompany,
  };
}

/** The path of the first tab the person may open, or `null` when there is none. */
export function firstOrgTab(context: SessionContext, customRoles: boolean): string | null {
  const tabs = orgTabs(context, customRoles);
  if (tabs.members) return "/org/members";
  if (tabs.invitations) return "/org/invitations";
  if (tabs.roles) return "/org/roles";
  return tabs.settings ? "/org/settings" : null;
}

/**
 * What to call a member on the screen: first and last name; without them the email; `null` when the account is deleted
 * (the screen then says so in words; an id is never shown).
 */
export function memberName(
  row: Pick<MemberRow, "firstName" | "lastName" | "email">,
): string | null {
  const full = [row.firstName, row.lastName]
    .map((part) => part?.trim() ?? "")
    .filter((part) => part !== "")
    .join(" ");
  if (full !== "") return full;
  const email = row.email?.trim() ?? "";
  return email === "" ? null : email;
}

/** The email of the account, or `null` when it is deleted. */
export function memberEmail(row: Pick<MemberRow, "email">): string | null {
  const email = row.email?.trim() ?? "";
  return email === "" ? null : email;
}

/**
 * "You are alone": the company has one member and it is the person. Only on the list without search or filter, because
 * the total of a filtered list says nothing about the company.
 */
export function isAlone(
  rows: readonly MemberRow[],
  total: number,
  state: Pick<TableState, "q" | "filters">,
  context: SessionContext,
): boolean {
  const [only] = rows;
  return (
    total === 1 &&
    rows.length === 1 &&
    state.q === "" &&
    Object.keys(state.filters).length === 0 &&
    only !== undefined &&
    isSelf(only, context)
  );
}

/**
 * A server action takes anything from the browser: only a plain numeric id goes into a path or a query of the backend.
 * Returns the id, or `null` when it is not one.
 */
export const readId = (value: unknown): string | null =>
  typeof value === "string" && /^\d{1,18}$/.test(value) ? value : null;

/** A role code as it travels in a body: a short word, never free text. */
export const readRoleCode = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z0-9_.-]{1,60}$/.test(value) ? value : null;
