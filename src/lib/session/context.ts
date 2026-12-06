import { z } from "zod";

/** Session context (specs/030-roles-and-navigation.md, section 3). Roles are never compared by id. */
export type SystemKey = "super_admin" | "admin" | "client" | "owner";

export interface SessionContext {
  user: { id: string; email: string; name: string };
  role: { code: string; name: string; level: number; systemKey: SystemKey | null };
  /** Multi-tenant only; `null` when the account is not working inside a company yet. */
  organization: { id: string; name: string; role: string; closesAt: string | null } | null;
  /** The account may start a company now (platform role, the switch and the limit; always false in single mode). */
  canCreateOrganization: boolean;
  /** Why not, when the backend says (`organization_limit`, `creation_not_allowed`); `null` when it may. */
  createOrganizationDenied: "organization_limit" | "creation_not_allowed" | null;
  /** Invitations waiting for the email of the account (0 when the email is not proven, or in single mode). */
  pendingInvitations: number;
  /** "user.get_all" -> "all" */
  permissions: ReadonlyMap<string, "all" | "own">;
  /** "ui.organizations" */
  ui: ReadonlySet<string>;
  /** Modules that are on. */
  modules: ReadonlySet<string>;
  tenancy: "single" | "multi";
  /** Session policy of the platform: `maxPerUser` 0 means no limit. */
  sessions: { maxPerUser: number; onLimit: string };
  locale: string;
  theme: "light" | "dark" | "system";
}

/**
 * Answer of `GET /me/context` (Tenshi 2.1, specs/080-backend-2.1.md item 3), `data` field of the envelope. The
 * permissions come as a list of `{ key, scope }` and the language and theme under `preferences`, as the backend
 * answers today.
 */
export const meContextSchema = z.object({
  user: z.object({ id: z.union([z.string(), z.number()]), email: z.string(), name: z.string() }),
  role: z.object({
    code: z.string(),
    name: z.string(),
    level: z.number(),
    system_key: z.enum(["super_admin", "admin", "client", "owner"]).nullable(),
  }),
  organization: z
    .object({
      id: z.union([z.string(), z.number()]),
      name: z.string().nullable(),
      role: z.string(),
      /** Backend 2.1j: the day a scheduled closing happens, for every member; `null` when none. */
      closes_at: z.string().nullish(),
    })
    .nullable(),
  /** Backend 2.1j: whether this account may create a company now. */
  can_create_organization: z.boolean().optional(),
  create_organization_denied: z.enum(["organization_limit", "creation_not_allowed"]).nullish(),
  /** Backend 2.1k: the invitations waiting for the email of the account (`0` without a proven email). */
  pending_invitations: z.number().int().min(0).optional(),
  permissions: z.array(z.object({ key: z.string(), scope: z.enum(["all", "own"]) })),
  ui: z.array(z.string()),
  modules: z.array(z.string()),
  tenancy: z.enum(["single", "multi"]),
  preferences: z.object({ locale: z.string(), theme: z.enum(["light", "dark", "system"]) }),
  /** Backend 2.1e; an older backend does not send it (no limit). */
  sessions: z
    .object({ max_per_user: z.number().int().min(0), on_limit: z.string().optional() })
    .optional(),
});
export type MeContextWire = z.infer<typeof meContextSchema>;

export function contextFromWire(wire: MeContextWire): SessionContext {
  return {
    user: { id: String(wire.user.id), email: wire.user.email, name: wire.user.name },
    role: {
      code: wire.role.code,
      name: wire.role.name,
      level: wire.role.level,
      systemKey: wire.role.system_key,
    },
    organization:
      wire.organization === null
        ? null
        : {
            id: String(wire.organization.id),
            name: wire.organization.name ?? "",
            role: wire.organization.role,
            closesAt: wire.organization.closes_at ?? null,
          },
    canCreateOrganization: wire.can_create_organization === true,
    createOrganizationDenied: wire.create_organization_denied ?? null,
    pendingInvitations: wire.pending_invitations ?? 0,
    permissions: new Map(wire.permissions.map((item) => [item.key, item.scope] as const)),
    ui: new Set(wire.ui),
    modules: new Set(wire.modules),
    tenancy: wire.tenancy,
    sessions: {
      maxPerUser: wire.sessions?.max_per_user ?? 0,
      onLimit: wire.sessions?.on_limit ?? "close_oldest",
    },
    locale: wire.preferences.locale,
    theme: wire.preferences.theme,
  };
}

export const can = (context: SessionContext, permission: string): boolean =>
  context.permissions.has(permission);

export const canAny = (context: SessionContext, permissions: readonly string[]): boolean =>
  permissions.some((permission) => context.permissions.has(permission));

export const hasModule = (context: SessionContext, module: string): boolean =>
  context.modules.has(module);

export const hasUi = (context: SessionContext, key: string): boolean => context.ui.has(key);

/** `"all"`, `"own"` or null: how far a permission reaches. */
export const scopeOf = (context: SessionContext, permission: string): "all" | "own" | null =>
  context.permissions.get(permission) ?? null;

/**
 * A customer account that works in no company yet (multi mode): it must create one or join one before anything else.
 * The people who run the platform (super admin, staff) have no company and do not need one.
 */
export const needsCompany = (context: SessionContext): boolean =>
  context.tenancy === "multi" &&
  context.organization === null &&
  (context.role.systemKey === "client" || context.role.level <= 10);

export type AreaPath = "/app" | "/org" | "/platform";

/**
 * Where a user lands after signing in: platform admins on /platform, organization owners and admins on /org,
 * everyone else on /app. Uses the system key of the role, never a role id.
 */
export function landingPath(context: SessionContext): AreaPath {
  const key = context.role.systemKey;
  if (key === "super_admin") return "/platform";
  if (key === "admin") return context.tenancy === "single" ? "/platform" : "/org";
  if (key === "owner") return "/org";
  return "/app";
}
