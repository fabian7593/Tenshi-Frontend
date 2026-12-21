import { z } from "zod";
import { logoSrc, normalizeAccent } from "../design/brand";

/** Session context (specs/030-roles-and-navigation.md, section 3). Roles are never compared by id. */
export type SystemKey = "super_admin" | "admin" | "client" | "owner";

/** What a support visit may do: `read` only looks, `write` acts like the owner except handing over and closing. */
export type SupportMode = "read" | "write";

export interface SupportVisit {
  mode: SupportMode;
  /** When the visit ends (ISO date). */
  until: string;
  reason: string;
  organizationId: string;
}

export interface SessionContext {
  user: { id: string; email: string; name: string };
  role: {
    code: string;
    name: string;
    level: number;
    systemKey: SystemKey | null;
    /** What the role lets the person do, when it has a description (backend 2.1x). */
    description?: string | null;
  };
  /**
   * Multi-tenant only; `null` when the account is not working inside a company yet. `kind`: `agency` (the company has
   * client workspaces), `client` (the person came in through the agency) or `standard`.
   */
  organization: {
    id: string;
    name: string;
    role: string;
    closesAt: string | null;
    kind: "standard" | "agency" | "client";
  } | null;
  /**
   * Only for a person of an agency inside one of its client workspaces: the agency and the role there. `null` for
   * everybody else (the people of a client never learn there is an agency).
   */
  agencyAccess: { agencyId: string; agencyName: string; agencyRole: string } | null;
  /**
   * The brand of the company that applies now (its plan has the feature): what the shell wears. `null`: the shell of
   * the SaaS. `logoSrc` is the address of the logo in this web.
   */
  branding: {
    displayName: string;
    logoSrc: string | null;
    accent: string | null;
    hidePoweredBy: boolean;
  } | null;
  /**
   * The session is a support visit (the platform entered the company, it is not a member): the mode, the end time and
   * the reason. `null` in a normal session. The banner on every page comes from it.
   */
  support: SupportVisit | null;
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
  /** The plan the person chose before paying, kept by the server (the price page, any device); `null`: none. */
  planIntent: {
    plan: string;
    price: number | null;
    name: string;
    /** How many people they chose, only for a price per person; absent otherwise. */
    seats?: number | null;
  } | null;
  /** Consents the account must accept (again) before it uses the app; empty when it has them all. */
  consentsMissing: readonly { type: string; version: string }[];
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
    name: z.string().nullable(),
    level: z.number(),
    system_key: z.enum(["super_admin", "admin", "client", "owner"]).nullable(),
    /** Backend 2.1x: what the role lets the person do (translated for the roles Tenshi ships); `null` when none. */
    description: z.string().nullish(),
  }),
  organization: z
    .object({
      id: z.union([z.string(), z.number()]),
      name: z.string().nullable(),
      role: z.string(),
      /** Backend 2.1j: the day a scheduled closing happens, for every member; `null` when none. */
      closes_at: z.string().nullish(),
      /** Backend 2.1l.2: `agency`, `client` (an agency person inside a workspace) or `standard`. */
      kind: z.enum(["standard", "agency", "client"]).nullish(),
    })
    .nullable(),
  /** Backend 2.1l.2: only for an agency person inside a client workspace. */
  agency_access: z
    .object({
      agency_id: z.union([z.string(), z.number()]),
      agency_name: z.string(),
      agency_role: z.string(),
    })
    .nullish(),
  /** Backend 2.1l.1: the brand that applies now; `null` when none does. */
  branding: z
    .object({
      display_name: z.string(),
      logo_url: z.string().nullish(),
      accent_color: z.string().nullish(),
      hide_powered_by: z.boolean().optional(),
    })
    .nullish(),
  /** Backend 2.1 (platform console): set when this session is a support visit; `null` in a normal session. */
  support: z
    .object({
      mode: z.enum(["read", "write"]),
      until: z.string(),
      reason: z.string(),
      organization_id: z.union([z.string(), z.number()]),
    })
    .nullish(),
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
  /** Backend 2.1k4: the plan this person chose before paying (the same in every company); `null`: none. */
  plan_intent: z
    .object({
      plan_code: z.string(),
      price_id: z.number().int().nullable(),
      plan_name: z.string(),
      /** Backend 2.1r: the seats chosen, only for a price per person. */
      quantity: z.number().int().min(1).nullish(),
    })
    .nullish(),
  /** Backend 2.1k4: the required consents this account has not accepted at their current version. */
  consents_missing: z.array(z.object({ type: z.string(), version: z.string() })).optional(),
});
export type MeContextWire = z.infer<typeof meContextSchema>;

export function contextFromWire(wire: MeContextWire): SessionContext {
  return {
    user: { id: String(wire.user.id), email: wire.user.email, name: wire.user.name },
    role: {
      code: wire.role.code,
      name: wire.role.name ?? "",
      level: wire.role.level,
      systemKey: wire.role.system_key,
      description: wire.role.description ?? null,
    },
    organization:
      wire.organization === null
        ? null
        : {
            id: String(wire.organization.id),
            name: wire.organization.name ?? "",
            role: wire.organization.role,
            closesAt: wire.organization.closes_at ?? null,
            kind: wire.organization.kind ?? "standard",
          },
    agencyAccess:
      wire.agency_access == null
        ? null
        : {
            agencyId: String(wire.agency_access.agency_id),
            agencyName: wire.agency_access.agency_name,
            agencyRole: wire.agency_access.agency_role,
          },
    branding:
      wire.branding == null
        ? null
        : {
            displayName: wire.branding.display_name,
            logoSrc: logoSrc(wire.branding.logo_url),
            accent:
              wire.branding.accent_color == null
                ? null
                : normalizeAccent(wire.branding.accent_color),
            hidePoweredBy: wire.branding.hide_powered_by === true,
          },
    support:
      wire.support === null || wire.support === undefined
        ? null
        : {
            mode: wire.support.mode,
            until: wire.support.until,
            reason: wire.support.reason,
            organizationId: String(wire.support.organization_id),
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
    planIntent:
      wire.plan_intent == null
        ? null
        : {
            plan: wire.plan_intent.plan_code,
            price: wire.plan_intent.price_id,
            name: wire.plan_intent.plan_name,
            seats: wire.plan_intent.quantity ?? null,
          },
    consentsMissing: wire.consents_missing ?? [],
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

/** What the people who run the platform can see of everybody (any of them makes a role one of the platform). */
const PLATFORM_WORK = [
  "user.get_all",
  "organization.get_all",
  "subscription.get_all",
  "payment.get_all",
  "notification.get_all",
  "audit.get_all",
] as const;

/**
 * Whether the person runs the platform: the super admin, the admin of an app without companies, or somebody of the team
 * with a role of its own (support, accounting...) that reaches everybody's data and is not inside a company now.
 */
export const runsPlatform = (context: SessionContext): boolean => {
  const key = context.role.systemKey;
  if (key === "super_admin") return true;
  if (key !== null) return key === "admin" && context.tenancy === "single";
  return (
    context.organization === null &&
    PLATFORM_WORK.some((permission) => context.permissions.get(permission) === "all")
  );
};

/**
 * Where a user lands after signing in: the people of the platform on /platform, organization owners and admins on /org,
 * everyone else on /app. Uses the system key of the role, never a role id. Nobody lands on a page that refuses them: an
 * account whose role is of a company but works in none goes to /app.
 */
export function landingPath(context: SessionContext): AreaPath {
  const key = context.role.systemKey;
  if (runsPlatform(context)) return "/platform";
  if ((key === "admin" || key === "owner") && context.organization !== null) return "/org";
  return "/app";
}

/**
 * The role of the person to show (the account menu, the profile): its name, its kind, its description, and where it
 * applies. `null` when the role has no name (it no longer exists): a code such as `org_owner` means nothing to a person.
 */
export function shownRole(context: SessionContext): {
  name: string;
  key: string | null;
  description: string | null;
  organization: string | null;
  agency: string | null;
} | null {
  const name = context.role.name.trim();
  if (name === "") return null;
  const organization = context.organization?.name.trim() ?? "";
  return {
    name,
    key: context.role.systemKey,
    description: context.role.description ?? null,
    organization: context.tenancy === "multi" && organization !== "" ? organization : null,
    agency: context.agencyAccess?.agencyName ?? null,
  };
}
