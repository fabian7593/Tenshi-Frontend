import { randomBytes } from "node:crypto";
import type { BackendClaims } from "@/lib/session/claims";
import type { SealKey } from "@/lib/session/seal";
import type { SessionContext } from "@/lib/session/context";

export const key = (id: string): SealKey => ({ id, key: randomBytes(32) });

/** Builds an unsigned JWT with the given claims (the web only reads exp, sid and org). */
export function fakeJwt(claims: BackendClaims): string {
  const part = (value: unknown) => Buffer.from(JSON.stringify(value)).toString("base64url");
  return `${part({ alg: "none", typ: "JWT" })}.${part(claims)}.c2ln`;
}

/** Valid production environment made of random values. */
export function productionEnv(
  overrides: Record<string, string | undefined> = {},
): Record<string, string | undefined> {
  return {
    NODE_ENV: "production",
    TENSHI_API_URL: "http://backend.internal:3000",
    TENSHI_API_KEY: randomBytes(24).toString("hex"),
    TENSHI_FRONTEND_SESSION_KEYS: `v2:${randomBytes(32).toString("base64")},v1:${randomBytes(32).toString("base64")}`,
    TENSHI_FRONTEND_ORIGIN: "https://app.example.com",
    ...overrides,
  };
}

export function makeContext(overrides: Partial<SessionContext> = {}): SessionContext {
  return {
    user: { id: "1", email: "user@example.com", name: "Example User" },
    role: { code: "client", name: "Client", level: 10, systemKey: "client" },
    organization: null,
    agencyAccess: null,
    branding: null,
    support: null,
    canCreateOrganization: false,
    createOrganizationDenied: null,
    pendingInvitations: 0,
    planIntent: null,
    consentsMissing: [],
    newsletter: null,
    permissions: new Map([["user.get_all", "all"] as const, ["document.get_one", "own"] as const]),
    ui: new Set(["ui.users"]),
    modules: new Set(["users", "documents", "preferences"]),
    tenancy: "single",
    sessions: { maxPerUser: 0, onLimit: "close_oldest" },
    locale: "en",
    theme: "system",
    ...overrides,
  };
}
