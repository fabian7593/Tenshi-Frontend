import { forbidden, invalid, ok, refuse } from "./companies";
import type { Call, Reply } from "./platform";
import { roleNameIn } from "./texts";
import {
  CATALOG,
  customRolesOn,
  dropRole,
  putRole,
  rolesOf,
  roleOf,
  templateOf,
  type MockRole,
  type Scope,
} from "./roles";

/**
 * The roles of a company in the mock, answering like backend 2.1j (`/organization_role/*`): the list, the detail, the
 * catalog of what the person may give, make, edit (a template makes the copy of the company), go back to the template
 * and delete. The rules are the real ones: nobody sees a role at their level or above (`404`, as if it did not exist),
 * nobody gives a permission they do not hold (`permission_not_held`) or a wider one (`scope_not_held`), a role in use is
 * not deleted (`role_in_use`) and, with `ORG_CUSTOM_ROLES` off, every change answers `409 custom_roles_disabled`.
 */

/** What the roles routes need to know about the request. */
export interface RoleRequest {
  organizationId: string;
  /** The level of the person, and the code of their role in this company. */
  level: number;
  roleCode: string | null;
  /** The permissions of the person with their scope. */
  permissions: Readonly<Record<string, Scope>>;
  /** People holding each role code (members who work in the company) and invitations waiting for it. */
  holders: (code: string) => number;
  waiting: (code: string) => number;
}

const LEVELS = { min: 11, max: 59 };
const CODE = /^[A-Za-z0-9_.:-]{1,100}$/;

const view = (role: MockRole, request: RoleRequest, withPermissions: boolean) => ({
  code: role.code,
  name: role.name,
  description: role.description,
  level: role.level,
  kind: role.kind,
  based_on: role.basedOn,
  based_on_name:
    role.basedOn === null
      ? null
      : (templateOf(request.organizationId, role.basedOn)?.name ?? role.name),
  assignable: role.assignable,
  editable:
    (role.kind !== "template" || role.orgEditable) && role.level < request.level && customRolesOn(),
  in_effect: true,
  permission_count: Object.keys(role.permissions).length,
  members_count: request.holders(role.code),
  ...(withPermissions
    ? {
        permissions: Object.entries(role.permissions)
          .map(([key, scope]) => ({ key, scope }))
          .sort((a, b) => a.key.localeCompare(b.key)),
      }
    : {}),
});

const sees = (role: MockRole, request: RoleRequest) =>
  role.level < request.level || role.code === request.roleCode;

/** A body that may carry `permissions: [{ key, scope }]`; `null` when it does not, `"bad"` when it is not a list of those. */
function readGrants(value: unknown): Record<string, Scope> | null | "bad" {
  if (value === undefined) return null;
  if (!Array.isArray(value)) return "bad";
  const grants: Record<string, Scope> = {};
  for (const item of value as unknown[]) {
    const key = (item as { key?: unknown } | null)?.key;
    const scope = (item as { scope?: unknown } | null)?.scope;
    if (typeof key !== "string" || (scope !== "all" && scope !== "own")) return "bad";
    grants[key] = scope;
  }
  return grants;
}

/** Rule 2 of the backend: only what is ADDED needs checking; it must exist and be held with a scope as wide. */
function checkGrants(
  next: Readonly<Record<string, Scope>>,
  current: Readonly<Record<string, Scope>>,
  request: RoleRequest,
): Reply | null {
  for (const [key, scope] of Object.entries(next)) {
    if (current[key] === scope || (current[key] === "all" && scope === "own")) continue;
    if (!CATALOG.some((item) => item.key === key)) return refuse(400, "unknown_permission");
    const held = request.permissions[key];
    if (held === undefined) return refuse(403, "permission_not_held");
    if (held === "own" && scope === "all") return refuse(403, "scope_not_held");
  }
  return null;
}

const checkText = (body: Record<string, unknown>, creating: boolean): Reply | null => {
  const { name, description } = body;
  if (name !== undefined || creating) {
    if (typeof name !== "string" || name.trim() === "") return invalid("name", "required");
    if (name.trim().length > 150) return invalid("name", "too_long", { max: 150 });
  }
  if (typeof description === "string" && description.length > 500)
    return invalid("description", "too_long", { max: 500 });
  return null;
};

export function routeRoles(call: Call, request: RoleRequest): Reply | null {
  const { method, path, query, body } = call;
  const { organizationId } = request;
  const code = query.get("code") ?? "";
  const mayRead = request.permissions["organization.member_read"] !== undefined;
  const mayManage = request.permissions["organization.role_manage"] !== undefined;
  const noChanges = (): Reply | null =>
    customRolesOn() ? null : refuse(409, "custom_roles_disabled");
  const found = (): MockRole | undefined => {
    const role = roleOf(organizationId, code);
    return role !== undefined && sees(role, request) ? role : undefined;
  };

  if (method === "GET" && path === "/organization_role/get_all") {
    if (!mayRead) return forbidden();
    const roles = rolesOf(organizationId)
      .filter((role) => sees(role, request))
      .sort((a, b) => b.level - a.level || a.code.localeCompare(b.code));
    // The role the framework ships reads in the language of the person; the ones of the project, as they were written
    const language = call.headers?.["accept-language"] ?? "en";
    return ok(
      roles.map((role) => ({
        ...view(role, request, false),
        name: roleNameIn(role.name, language),
      })),
      "The roles of the company",
    );
  }
  if (method === "GET" && path === "/organization_role/get") {
    if (!mayRead) return forbidden();
    const role = found();
    return role === undefined ? refuse(404, "not_found") : ok(view(role, request, true), "A role");
  }
  if (method === "GET" && path === "/organization_role/permissions") {
    if (!mayManage) return forbidden();
    return ok(
      CATALOG.map((item) => ({
        key: item.key,
        module: item.module,
        name: item.texts?.en.name ?? null,
        description: item.texts?.en.description ?? null,
        texts: item.texts,
        scoped: item.scoped,
        scope: "organization",
        is_ui: false,
        can_give: request.permissions[item.key] ?? null,
      })),
      "What the person can give",
    );
  }
  if (!path.startsWith("/organization_role/")) return null;
  if (!mayManage) return forbidden();
  const disabled = noChanges();
  if (disabled !== null) return disabled;

  if (method === "POST" && path === "/organization_role/add") {
    const bad = checkText(body, true);
    if (bad !== null) return bad;
    if (typeof body.code !== "string" || !CODE.test(body.code.trim()))
      return invalid("code", "format");
    const level = body.level;
    if (
      typeof level !== "number" ||
      !Number.isInteger(level) ||
      level < LEVELS.min ||
      level > LEVELS.max
    )
      return invalid("level", "out_of_range", LEVELS);
    if (level >= request.level) return refuse(403, "forbidden_level");
    const newCode = body.code.trim();
    if (
      templateOf(organizationId, newCode) !== undefined ||
      roleOf(organizationId, newCode) !== undefined
    )
      return refuse(409, "code_taken");
    if (newCode === "owner" || newCode === "admin") return refuse(409, "code_taken");
    const grants = readGrants(body.permissions);
    if (grants === "bad") return invalid("permissions", "invalid");
    const wrong = checkGrants(grants ?? {}, {}, request);
    if (wrong !== null) return wrong;
    const role: MockRole = {
      code: newCode,
      name: String(body.name).trim(),
      description:
        typeof body.description === "string" && body.description.trim() !== ""
          ? body.description.trim()
          : null,
      level,
      assignable: true,
      contextCode: newCode,
      systemKey: null,
      permissions: grants ?? {},
      kind: "own",
      basedOn: null,
      orgEditable: true,
    };
    putRole(organizationId, role);
    return ok(view(role, request, true), "Make a role");
  }

  const role = found();
  if (role === undefined) return refuse(404, "not_found");
  if (role.level >= request.level) return refuse(403, "forbidden_level");

  if (method === "PUT" && path === "/organization_role/edit") {
    if (role.kind === "template" && !role.orgEditable) return refuse(409, "not_editable");
    const bad = checkText(body, false);
    if (bad !== null) return bad;
    const grants = readGrants(body.permissions);
    if (grants === "bad") return invalid("permissions", "invalid");
    if (body.level !== undefined) {
      const level = body.level;
      if (
        typeof level !== "number" ||
        !Number.isInteger(level) ||
        level < LEVELS.min ||
        level > LEVELS.max
      )
        return invalid("level", "out_of_range", LEVELS);
      if (level >= request.level) return refuse(403, "forbidden_level");
      if (role.kind !== "own" && level !== role.level) return refuse(409, "not_editable");
    }
    const wrong = checkGrants(grants ?? role.permissions, role.permissions, request);
    if (wrong !== null) return wrong;
    const changed: MockRole = {
      ...role,
      kind: role.kind === "template" ? "customized" : role.kind,
      basedOn: role.kind === "template" ? role.code : role.basedOn,
      name: typeof body.name === "string" ? body.name.trim() : role.name,
      description:
        typeof body.description === "string"
          ? body.description.trim() === ""
            ? null
            : body.description.trim()
          : role.description,
      level: typeof body.level === "number" ? body.level : role.level,
      permissions: grants ?? role.permissions,
    };
    putRole(organizationId, changed);
    return ok(view(changed, request, true), "Edit a role");
  }

  if (method === "POST" && path === "/organization_role/reset") {
    if (role.kind !== "customized") return refuse(409, "not_customized");
    dropRole(organizationId, role.code);
    const template = roleOf(organizationId, role.code);
    return template === undefined
      ? refuse(404, "not_found")
      : ok(view(template, request, true), "Back to the template");
  }

  if (method === "DELETE" && path === "/organization_role/delete") {
    if (role.kind !== "own") return refuse(409, "not_customized");
    if (request.holders(role.code) + request.waiting(role.code) > 0)
      return refuse(409, "role_in_use");
    dropRole(organizationId, role.code);
    return ok({ code: role.code }, "Delete a role");
  }
  return null;
}
