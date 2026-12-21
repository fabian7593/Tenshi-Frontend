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

export type { ApiError };
const anyEnvelope = envelope(z.unknown());

const grant = z.object({ key: z.string(), scope: z.enum(["all", "own"]) });
const roleWire = z.object({
  code: z.string(),
  name: z.string().nullish(),
  description: z.string().nullish(),
  level: z.number().nullish(),
  system_key: z.string().nullish(),
  is_public: z.boolean().nullish(),
  is_default: z.boolean().nullish(),
  is_org_assignable: z.boolean().nullish(),
  permission_count: z.number().nullish(),
});
const catalogWire = z.object({
  key: z.string(),
  module: z.string().nullish(),
  name: z.string().nullish(),
  description: z.string().nullish(),
  scope: z.enum(["platform", "organization"]).nullish(),
  scoped: z.boolean().nullish(),
  is_ui: z.boolean().nullish(),
});

export interface Role {
  code: string;
  name: string;
  description: string;
  level: number;
  systemKey: string | null;
  isPublic: boolean;
  isDefault: boolean;
  isOrgAssignable: boolean;
  permissionCount: number;
}
export interface PermissionInfo {
  key: string;
  module: string;
  /** What the permission lets do, in the language of the page; `null` when it declares no text (the key is shown). */
  name: string | null;
  description: string;
  /** Where it reaches: the whole platform, or inside a company (multi-tenant). */
  area: "platform" | "organization";
  scoped: boolean;
  isUi: boolean;
}
export interface Grant {
  key: string;
  scope: "all" | "own";
}

const toRole = (wire: z.infer<typeof roleWire>): Role => ({
  code: wire.code,
  name: wire.name ?? wire.code,
  description: wire.description ?? "",
  level: wire.level ?? 0,
  systemKey: wire.system_key ?? null,
  isPublic: wire.is_public === true,
  isDefault: wire.is_default === true,
  isOrgAssignable: wire.is_org_assignable === true,
  permissionCount: wire.permission_count ?? 0,
});

/**
 * Every call says the language of the page: the roles Tenshi ships and the permissions come named in it, and an edit that
 * sends that same name back changes nothing (the backend knows the text it showed).
 */
async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
  } = {},
): Promise<Result<Output<S>, ApiError>> {
  const headers = await languageHeader();
  return tenshi().request({ method, path, accessToken: session.at, schema, headers, ...options });
}

/** `GET /roles` with the list conventions (`page`, `size`, `sort`, `order`, `q`, filters). */
export async function listRoles(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: Role[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/roles", listEnvelope(roleWire), { query });
  if (!result.ok) return result;
  const rows = result.value.data.map(toRole);
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}

/** `GET /roles/{code}`: the role with its permissions. */
export async function getRole(
  session: SessionData,
  code: string,
): Promise<Result<{ role: Role; grants: Grant[] }, ApiError>> {
  const result = await call(
    session,
    "GET",
    `/roles/${encodeURIComponent(code)}`,
    envelope(roleWire.extend({ permissions: z.array(grant) })),
  );
  return result.ok
    ? {
        ok: true,
        value: { role: toRole(result.value.data), grants: result.value.data.permissions },
      }
    : result;
}

/**
 * `GET /permissions`: every permission, with its module (the editor shows only the modules that are on) and its name and
 * description in the language of the page.
 */
export async function listPermissionCatalog(
  session: SessionData,
): Promise<Result<PermissionInfo[], ApiError>> {
  const result = await call(session, "GET", "/permissions", envelope(z.array(catalogWire)));
  return result.ok
    ? {
        ok: true,
        value: result.value.data.map((item) => ({
          key: item.key,
          module: (item.module ?? "core").toLowerCase(),
          name: item.name ?? null,
          description: item.description ?? "",
          area: item.scope ?? "platform",
          scoped: item.scoped === true,
          isUi: item.is_ui === true,
        })),
      }
    : result;
}

export interface RoleBody {
  code?: string;
  name: string;
  description: string | null;
  level: number;
  isPublic: boolean;
  isDefault: boolean;
  isOrgAssignable?: boolean;
}

const wireBody = (input: RoleBody) => ({
  code: input.code,
  name: input.name,
  description: input.description,
  level: input.level,
  is_public: input.isPublic,
  is_default: input.isDefault,
  is_org_assignable: input.isOrgAssignable,
});

export async function createRole(
  session: SessionData,
  input: RoleBody,
): Promise<Result<unknown, ApiError>> {
  return call(session, "POST", "/roles", anyEnvelope, { body: wireBody(input) });
}

export async function updateRole(
  session: SessionData,
  code: string,
  input: RoleBody,
): Promise<Result<unknown, ApiError>> {
  return call(session, "PUT", `/roles/${encodeURIComponent(code)}`, anyEnvelope, {
    body: { ...wireBody(input), code: undefined },
  });
}

export async function deleteRole(
  session: SessionData,
  code: string,
): Promise<Result<unknown, ApiError>> {
  return call(session, "DELETE", `/roles/${encodeURIComponent(code)}`, anyEnvelope);
}

/** `PUT /roles/{code}/permissions`: the list replaces the permissions of the role. */
export async function saveGrants(
  session: SessionData,
  code: string,
  grants: readonly Grant[],
): Promise<Result<unknown, ApiError>> {
  return call(session, "PUT", `/roles/${encodeURIComponent(code)}/permissions`, anyEnvelope, {
    body: { permissions: grants },
  });
}

const memberWire = listEnvelope(
  z.object({
    id: z.union([z.string(), z.number()]),
    full_name: z.string().nullish(),
    email: z.string(),
  }),
);

/** `GET /User/get_all?role_code=`: who has the role (the first ones and the total). */
export async function listMembers(
  session: SessionData,
  code: string,
): Promise<
  Result<{ rows: { id: string; name: string; email: string }[]; total: number }, ApiError>
> {
  const result = await call(session, "GET", "/User/get_all", memberWire, {
    query: { role_code: code, size: 20 },
  });
  if (!result.ok) return result;
  const rows = result.value.data.map((row) => ({
    id: String(row.id),
    name: row.full_name ?? "",
    email: row.email,
  }));
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}
