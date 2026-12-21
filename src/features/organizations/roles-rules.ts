import { can, type SessionContext } from "@/lib/session/context";

/**
 * The rules of the Roles tab (list and editor) in plain functions (no React, no network), so each one has a test. They
 * only decide what to SHOW: the backend checks every action again and its answer is the last word. Nobody sees a role
 * at their level or above (the backend leaves it out), and nobody gives a permission they do not hold.
 */

export type RoleKind = "template" | "customized" | "own";
export type Scope = "all" | "own";

/** The levels a company's own role may have: above the member (10), below the admin template (60). */
export const OWN_ROLE_LEVELS = { min: 11, max: 59 } as const;
export const ROLE_NAME_MAX = 150;
export const ROLE_DESCRIPTION_MAX = 500;
/** The backend allows 100; the code the web makes from a name stays far from it. */
export const ROLE_CODE_MAX = 60;

export interface Grant {
  key: string;
  scope: Scope;
}

/** A role of the company as `GET /organization_role/get_all` (and `get`, which also brings `permissions`) sends it. */
export interface CompanyRole {
  code: string;
  name: string;
  description: string | null;
  level: number;
  kind: RoleKind;
  /** The code of the template a copy comes from. */
  basedOn: string | null;
  /** The name of that template, in the language of the person. */
  basedOnName: string | null;
  /** The company can give it to members and in invitations. */
  assignable: boolean;
  /** The person may change it (the level rule is already applied by the backend). */
  editable: boolean;
  /** `false`: an own role that the switch of custom roles being off leaves aside. */
  inEffect: boolean;
  permissionCount: number;
  membersCount: number;
  permissions?: Grant[];
}

/** One permission of the catalog of the company (`GET /organization_role/permissions`). */
export interface CatalogPermission {
  key: string;
  module: string;
  name: string | null;
  description: string | null;
  texts: Partial<Record<string, { name: string; description: string | null } | null>> | null;
  scoped: boolean;
  isUi: boolean;
  /** What the person can give of it: everything, only "their own rows", or nothing. */
  canGive: Scope | null;
}

/**
 * The Roles tab exists for whoever holds `organization.role_manage`, inside a company of a multi-company app, when the
 * app lets each company edit its roles (`org_custom_roles`).
 */
export function canManageRoles(context: SessionContext, customRoles: boolean): boolean {
  return (
    customRoles &&
    context.tenancy === "multi" &&
    context.organization !== null &&
    can(context, "organization.role_manage")
  );
}

/** The roles from the highest level to the lowest; the same level by name. */
export const ladderOf = (roles: readonly CompanyRole[]): CompanyRole[] =>
  [...roles].sort((a, b) => b.level - a.level || a.name.localeCompare(b.name));

/**
 * The role of the person is the one that is not below them: the backend lists only the roles below their level and
 * their own, so a role at their level or above can only be theirs. It is shown read-only and marked "You".
 */
export const isOwnRole = (role: Pick<CompanyRole, "level">, context: SessionContext): boolean =>
  role.level >= context.role.level;

/** May the person open the editor of this role? Not their own, and only what the backend marks as editable. */
export const canEditRole = (role: CompanyRole, context: SessionContext): boolean =>
  role.editable && !isOwnRole(role, context);

/** The levels the person may give to a role of their company's own: 11 to 59 and below their own level. */
export function levelRange(actorLevel: number): { min: number; max: number } {
  return { min: OWN_ROLE_LEVELS.min, max: Math.min(OWN_ROLE_LEVELS.max, actorLevel - 1) };
}

/** Whether the company has any room for a new role: the range holds at least one level. */
export const canCreateRole = (actorLevel: number): boolean => {
  const range = levelRange(actorLevel);
  return range.max >= range.min;
};

/** A code as a person would read it: `billing_viewer` becomes "Billing viewer". */
export function humanizeCode(code: string): string {
  const words = code.replace(/[_.:-]+/g, " ").trim();
  return words === "" ? code : words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The code of a new role, made from its name: lowercase letters and digits joined with `_`, without accents. A code
 * already in use gets `_2`, `_3`... The backend has the last word (a template code it knows and the web does not).
 */
export function codeFromName(name: string, taken: readonly string[]): string {
  const base =
    name
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, ROLE_CODE_MAX - 4) || "role";
  const used = new Set(taken.map((code) => code.toLowerCase()));
  if (!used.has(base)) return base;
  for (let number = 2; ; number += 1) {
    const candidate = `${base}_${String(number)}`;
    if (!used.has(candidate)) return candidate;
  }
}

/** A role code as the route takes it (`?code=`): the letters, digits and `_ . : -` the backend allows. */
export const readCode = (value: unknown): string | null =>
  typeof value === "string" && /^[A-Za-z0-9_.:-]{1,100}$/.test(value) ? value : null;

// ---- the permissions of the editor ----

export interface PermissionView {
  key: string;
  name: string;
  description: string | null;
  scoped: boolean;
  canGive: Scope | null;
}

export interface PermissionGroup {
  module: string;
  items: PermissionView[];
}

/** Name and description of a permission in the language of the person; without a text the key is the name. */
export function permissionTexts(
  permission: CatalogPermission,
  locale: string,
): { name: string; description: string | null } {
  const own = permission.texts?.[locale];
  return {
    name: own?.name ?? permission.name ?? permission.key,
    description: own === undefined || own === null ? permission.description : own.description,
  };
}

/** The permissions grouped by module (the modules by name, the permissions by the name the person reads). */
export function groupPermissions(
  catalog: readonly CatalogPermission[],
  locale: string,
): PermissionGroup[] {
  const groups = new Map<string, PermissionView[]>();
  for (const permission of catalog) {
    const texts = permissionTexts(permission, locale);
    const view: PermissionView = {
      key: permission.key,
      name: texts.name,
      description: texts.description,
      scoped: permission.scoped,
      canGive: permission.canGive,
    };
    groups.set(permission.module, [...(groups.get(permission.module) ?? []), view]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([module, items]) => ({
      module,
      items: items.sort(
        (a, b) => a.name.localeCompare(b.name, locale) || a.key.localeCompare(b.key),
      ),
    }));
}

/**
 * Why a switch is limited: the person does not hold the permission, so they cannot give it. `not_held`: it is off and
 * stays off. `remove_only`: the role already has it, and the person may take it away (taking a permission away is
 * always allowed, as in the backend) but cannot give it back.
 */
export type LockReason = "not_held" | "remove_only";

export interface SwitchState {
  on: boolean;
  /** The switch cannot move: a permission the person does not hold, that the role does not have. */
  disabled: boolean;
  reason: LockReason | null;
  /** The scope the choice shows (`null` when the permission has no scope or is off). */
  scope: Scope | null;
  /** The scope cannot change: the person does not hold the permission. */
  scopeLocked: boolean;
  /** "Everything" is off for a person who can only give "their own rows". */
  canChooseAll: boolean;
}

/** How the switch of one permission looks: on or off, whether it can move, and the scope choice of a scoped one. */
export function switchState(
  permission: Pick<PermissionView, "scoped" | "canGive">,
  chosen: ReadonlyMap<string, Scope>,
  key: string,
): SwitchState {
  const scope = chosen.get(key);
  const on = scope !== undefined;
  const notHeld = permission.canGive === null;
  return {
    on,
    disabled: notHeld && !on,
    reason: notHeld ? (on ? "remove_only" : "not_held") : null,
    scope: permission.scoped ? (scope ?? null) : null,
    scopeLocked: notHeld,
    canChooseAll: permission.canGive !== "own",
  };
}

/** The scope a permission gets when it is turned on: as wide as the person may give. */
export const defaultScope = (permission: Pick<PermissionView, "canGive">): Scope =>
  permission.canGive === "own" ? "own" : "all";

/** The grants of a role as a map by key (the shape the editor works on). */
export const grantMap = (grants: readonly Grant[]): Map<string, Scope> =>
  new Map(grants.map((grant) => [grant.key, grant.scope]));

/**
 * What the editor sends as the permissions of the role: what the person chose, plus every grant of the role that the
 * catalog does not list (the backend replaces the whole list, and a permission the screen cannot show must stay).
 */
export function grantsToSend(
  chosen: ReadonlyMap<string, Scope>,
  initial: readonly Grant[],
  listed: ReadonlySet<string>,
): Grant[] {
  const hidden = initial.filter((grant) => !listed.has(grant.key));
  return [...hidden, ...[...chosen].map(([key, scope]) => ({ key, scope }))];
}

/** Everything a person has to say to the backend to save a role, already checked at the edges. */
export interface RoleDraft {
  name: string;
  description: string;
  level: number;
}

/** The name of a role of the form: trimmed, 1 to 150 characters. `null` when it is not valid. */
export function readRoleName(value: unknown): string | null {
  const name = typeof value === "string" ? value.trim() : "";
  return name === "" || name.length > ROLE_NAME_MAX ? null : name;
}
