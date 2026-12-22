import "server-only";
import { deviceOf } from "@/lib/device-of";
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

const text = z.string().nullish();
const userWire = z.object({
  id: z.union([z.string(), z.number()]),
  first_name: text,
  lastName: text,
  full_name: text,
  user_name: text,
  email: z.string(),
  role: text,
  role_name: text,
  can_manage: z.boolean().nullish(),
  language: text,
  account_status: text,
});

export interface UserRow {
  id: string;
  firstName: string;
  lastName: string;
  fullName: string;
  email: string;
  roleCode: string;
  /** The name of the role in the language of the page; empty when the role no longer exists. */
  roleName: string;
  /** Whether the person who looks may change this account (it is below them, and it is not theirs). */
  canManage: boolean;
  status: string;
  language: string;
}

const toRow = (wire: z.infer<typeof userWire>): UserRow => {
  const firstName = wire.first_name ?? "";
  const lastName = wire.lastName ?? "";
  return {
    id: String(wire.id),
    firstName,
    lastName,
    fullName: wire.full_name ?? `${firstName} ${lastName}`.trim(),
    email: wire.email,
    roleCode: wire.role ?? "",
    roleName: wire.role_name ?? "",
    canManage: wire.can_manage === true,
    status: wire.account_status ?? "",
    language: wire.language ?? "",
  };
};

async function call<S extends z.ZodType>(
  session: SessionData,
  method: HttpMethod,
  path: string,
  schema: S,
  options: {
    body?: unknown;
    query?: Record<string, string | number | boolean | undefined>;
    headers?: Record<string, string>;
  } = {},
): Promise<Result<Output<S>, ApiError>> {
  // The names of the roles come in the language of the page
  const headers = await languageHeader();
  return tenshi().request({ method, path, accessToken: session.at, schema, headers, ...options });
}

/** `GET /User/get_all` with `page`, `size`, `sort`, `order`, `q` and the filters; `total` comes with the answer. */
export async function listUsers(
  session: SessionData,
  query: Record<string, string | number>,
): Promise<Result<{ rows: UserRow[]; total: number }, ApiError>> {
  const result = await call(session, "GET", "/User/get_all", listEnvelope(userWire), { query });
  if (!result.ok) return result;
  const rows = result.value.data.map(toRow);
  return { ok: true, value: { rows, total: result.value.pagination?.total ?? rows.length } };
}

/** `GET /User/get?id=`. */
export async function getUser(
  session: SessionData,
  id: string,
): Promise<Result<UserRow, ApiError>> {
  const result = await call(session, "GET", "/User/get", envelope(userWire), { query: { id } });
  return result.ok ? { ok: true, value: toRow(result.value.data) } : result;
}

/** `POST /User/add`. Without a password the person chooses it with the link of the email they receive. */
export async function createUser(
  session: SessionData,
  input: {
    firstName: string;
    lastName: string;
    email: string;
    password?: string;
    roleCode: string;
    /** The language of the app and of its emails (the backend uses its default one when it is missing). */
    language?: string;
  },
): Promise<Result<UserRow, ApiError>> {
  const result = await call(session, "POST", "/User/add", envelope(userWire), {
    body: {
      first_name: input.firstName,
      last_name: input.lastName,
      email: input.email,
      password: input.password,
      role_code: input.roleCode,
      language: input.language,
      is_active_from_email: true,
      account_status: "active",
    },
  });
  return result.ok ? { ok: true, value: toRow(result.value.data) } : result;
}

/** `PUT /User/edit?id=`: name, email and status (the role has its own route, with the anti-escalation rules). */
export async function updateUser(
  session: SessionData,
  id: string,
  change: { firstName?: string; lastName?: string; email?: string; status?: string },
): Promise<Result<unknown, ApiError>> {
  return call(session, "PUT", "/User/edit", anyEnvelope, {
    query: { id },
    body: {
      first_name: change.firstName,
      last_name: change.lastName,
      email: change.email,
      account_status: change.status,
    },
  });
}

export async function deleteUser(
  session: SessionData,
  id: string,
): Promise<Result<unknown, ApiError>> {
  return call(session, "DELETE", "/User/delete", anyEnvelope, { query: { id } });
}

/** `PUT /users/{id}/role`: the backend refuses a role the actor does not fully hold (anti-escalation). */
export async function changeUserRole(
  session: SessionData,
  id: string,
  roleCode: string,
): Promise<Result<unknown, ApiError>> {
  return call(session, "PUT", `/users/${encodeURIComponent(id)}/role`, anyEnvelope, {
    body: { role_code: roleCode },
  });
}

const sessionsWire = listEnvelope(
  z.object({
    id: z.string(),
    method: text,
    ip_address: text,
    user_agent: text,
    device: text,
    started_at: z.string(),
    last_activity_at: text,
    active: z.boolean().nullish(),
  }),
);

export interface UserSession {
  id: string;
  userAgent: string;
  ip: string;
  lastActivityAt: string;
}

/** `GET /users/{id}/sessions`. */
export async function listUserSessions(
  session: SessionData,
  id: string,
): Promise<Result<UserSession[], ApiError>> {
  const result = await call(
    session,
    "GET",
    `/users/${encodeURIComponent(id)}/sessions`,
    sessionsWire,
    {
      query: { size: 100 },
    },
  );
  if (!result.ok) return result;
  return {
    ok: true,
    value: result.value.data
      .filter((row) => row.active !== false)
      .map((row) => ({
        id: row.id,
        userAgent: deviceOf(row),
        ip: row.ip_address ?? "",
        lastActivityAt: row.last_activity_at ?? row.started_at,
      })),
  };
}

/** `DELETE /users/{id}/sessions` (all) or `/users/{id}/sessions/{sessionId}` (one). */
export async function closeUserSessions(
  session: SessionData,
  id: string,
  sessionId?: string,
): Promise<Result<unknown, ApiError>> {
  const base = `/users/${encodeURIComponent(id)}/sessions`;
  return call(
    session,
    "DELETE",
    sessionId === undefined ? base : `${base}/${encodeURIComponent(sessionId)}`,
    anyEnvelope,
  );
}

const roleOptionsWire = listEnvelope(
  z.object({
    code: z.string(),
    name: z.string().nullish(),
    description: z.string().nullish(),
    level: z.number().nullish(),
    is_default: z.boolean().nullish(),
    can_assign: z.boolean().nullish(),
  }),
);

export interface RoleOption {
  code: string;
  name: string;
  description: string;
  level: number;
  /** The one new accounts receive. */
  isDefault: boolean;
  /** Whether the person may give it to an account of the platform (the backend knows the rules). */
  canGive: boolean;
}

/** `GET /roles`: roles to choose from (names for the table, options for the forms). */
export async function listRoleOptions(
  session: SessionData,
): Promise<Result<RoleOption[], ApiError>> {
  const result = await call(session, "GET", "/roles", roleOptionsWire, {
    query: { size: 200 },
  });
  return result.ok
    ? {
        ok: true,
        value: result.value.data.map((role) => ({
          code: role.code,
          name: role.name ?? role.code,
          description: role.description ?? "",
          level: role.level ?? 0,
          isDefault: role.is_default === true,
          canGive: role.can_assign === true,
        })),
      }
    : result;
}
