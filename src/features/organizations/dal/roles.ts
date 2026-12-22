import "server-only";
import { z } from "zod";
import {
  envelope,
  tenshi,
  type ApiError,
  type HttpMethod,
  type Output,
  type Result,
} from "@/lib/tenshi";
import { languageHeader } from "@/lib/i18n/backend-language";
import type { SessionData } from "@/lib/session/payload";
import type { CatalogPermission, CompanyRole, Grant } from "../roles-rules";

/**
 * The roles of the company (backend 2.1j, roles per company): the list, one role with its permissions, the catalog of
 * what the person may give, and the changes (make, edit, go back to the template, delete). Every route needs
 * `organization.role_manage` except the list and the detail (`organization.member_read`).
 */

const grantWire = z.object({ key: z.string(), scope: z.enum(["all", "own"]) });

const roleWire = z.object({
  code: z.string(),
  name: z.string(),
  description: z.string().nullable(),
  level: z.number(),
  kind: z.enum(["template", "customized", "own"]),
  based_on: z.string().nullable(),
  based_on_name: z.string().nullable(),
  assignable: z.boolean(),
  editable: z.boolean(),
  in_effect: z.boolean(),
  permission_count: z.number(),
  members_count: z.number(),
  permissions: z.array(grantWire).optional(),
});

const textWire = z.object({ name: z.string(), description: z.string().nullable() }).nullable();

/** `GET /organization_role/permissions`: the shape of `GET /permissions` plus `can_give`. */
const catalogWire = z.object({
  key: z.string(),
  module: z.string(),
  name: z.string().nullable(),
  description: z.string().nullable(),
  texts: z.record(z.string(), textWire).nullable(),
  scoped: z.boolean(),
  scope: z.string(),
  is_ui: z.boolean(),
  can_give: z.enum(["all", "own"]).nullable(),
});

const anyData = envelope(z.unknown());

/**
 * Every call says the language of the page: the roles Tenshi ships come named in it, and an edit that sends that same
 * name back changes nothing (the backend knows the text it showed).
 */
async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: { body?: unknown; query?: Record<string, string | number | boolean | undefined> } = {},
): Promise<Result<Output<S>, ApiError>> {
  const headers = await languageHeader();
  return tenshi().request({ method, path, accessToken: session.at, schema, headers, ...options });
}

const toRole = (wire: z.infer<typeof roleWire>): CompanyRole => ({
  code: wire.code,
  name: wire.name,
  description: wire.description,
  level: wire.level,
  kind: wire.kind,
  basedOn: wire.based_on,
  basedOnName: wire.based_on_name,
  assignable: wire.assignable,
  editable: wire.editable,
  inEffect: wire.in_effect,
  permissionCount: wire.permission_count,
  membersCount: wire.members_count,
  ...(wire.permissions === undefined ? {} : { permissions: wire.permissions }),
});

/** `GET /organization_role/get_all`: the roles below the person's level, and their own, with their numbers. */
export async function listCompanyRoles(
  session: SessionData,
): Promise<Result<CompanyRole[], ApiError>> {
  const result = await call(
    session,
    "GET",
    "/organization_role/get_all",
    envelope(z.array(roleWire)),
  );
  return result.ok ? { ok: true, value: result.value.data.map(toRole) } : result;
}

/** `GET /organization_role/get?code=`: one role with its permissions. A role the person may not see answers `404`. */
export async function getCompanyRole(
  session: SessionData,
  code: string,
): Promise<Result<CompanyRole, ApiError>> {
  const result = await call(session, "GET", "/organization_role/get", envelope(roleWire), {
    query: { code },
  });
  return result.ok ? { ok: true, value: toRole(result.value.data) } : result;
}

/** `GET /organization_role/permissions`: the permissions a company role may hold, and what the person can give of each. */
export async function listGrantable(
  session: SessionData,
): Promise<Result<CatalogPermission[], ApiError>> {
  const result = await call(
    session,
    "GET",
    "/organization_role/permissions",
    envelope(z.array(catalogWire)),
  );
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data.map((wire) => ({
      key: wire.key,
      module: wire.module,
      name: wire.name,
      description: wire.description,
      texts: wire.texts,
      scoped: wire.scoped,
      isUi: wire.is_ui,
      canGive: wire.can_give,
    })),
  };
}

/** What the form of a new role sends. */
export interface NewRole {
  code: string;
  name: string;
  description: string | null;
  level: number;
  permissions: readonly Grant[];
}

/** `POST /organization_role/add`: a role of the company's own (level 11 to 59, below the person). */
export async function addCompanyRole(
  session: SessionData,
  role: NewRole,
): Promise<Result<CompanyRole, ApiError>> {
  const result = await call(session, "POST", "/organization_role/add", envelope(roleWire), {
    body: role,
  });
  return result.ok ? { ok: true, value: toRole(result.value.data) } : result;
}

/** What the editor changes. `level` is only for roles of the company's own: a copy keeps the level of its template. */
export interface RoleChange {
  name: string;
  description: string | null;
  level?: number;
  permissions: readonly Grant[];
}

/** `PUT /organization_role/edit?code=`: editing a template makes the copy of this company (the template is untouched). */
export async function editCompanyRole(
  session: SessionData,
  code: string,
  change: RoleChange,
): Promise<Result<CompanyRole, ApiError>> {
  const result = await call(session, "PUT", "/organization_role/edit", envelope(roleWire), {
    query: { code },
    body: change,
  });
  return result.ok ? { ok: true, value: toRole(result.value.data) } : result;
}

/** `POST /organization_role/reset?code=`: the copy goes away and the people who had it get the template again. */
export async function resetCompanyRole(
  session: SessionData,
  code: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "POST", "/organization_role/reset", anyData, {
    query: { code },
  });
  return result.ok ? { ok: true, value: true } : result;
}

/** `DELETE /organization_role/delete?code=`: a role of the company's own that nobody has and no invitation offers. */
export async function deleteCompanyRole(
  session: SessionData,
  code: string,
): Promise<Result<true, ApiError>> {
  const result = await call(session, "DELETE", "/organization_role/delete", anyData, {
    query: { code },
  });
  return result.ok ? { ok: true, value: true } : result;
}
