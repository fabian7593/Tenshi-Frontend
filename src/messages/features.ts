import type { Messages } from "@/lib/i18n/messages";

/**
 * Texts of each feature: `features/<module>/messages/<locale>.json`. The generator (phase 1c) adds one line per
 * feature to each list. This file lives outside `lib/` and `features/` so that neither layer imports the other.
 */
type Loader = () => Promise<Messages>;

export const featureMessageLoaders: Record<"en" | "es", readonly Loader[]> = {
  en: [
    async () => (await import("../features/auth/messages/en.json")).default,
    async () => (await import("../features/account/messages/en.json")).default,
    async () => (await import("../features/users/messages/en.json")).default,
    async () => (await import("../features/roles/messages/en.json")).default,
    async () => (await import("../features/audit/messages/en.json")).default,
    async () => (await import("../features/notification/messages/en.json")).default,
    async () => (await import("../features/organizations/messages/en.json")).default,
    async () => (await import("../features/billing/messages/en.json")).default,
    async () => (await import("../features/credits/messages/en.json")).default,
    async () => (await import("../features/metrics/messages/en.json")).default,
    async () => (await import("../features/notices/messages/en.json")).default,
    async () => (await import("../features/legal/messages/en.json")).default,
    async () => (await import("../features/branding/messages/en.json")).default,
    async () => (await import("../features/agency/messages/en.json")).default,
  ],
  es: [
    async () => (await import("../features/auth/messages/es.json")).default,
    async () => (await import("../features/account/messages/es.json")).default,
    async () => (await import("../features/users/messages/es.json")).default,
    async () => (await import("../features/roles/messages/es.json")).default,
    async () => (await import("../features/audit/messages/es.json")).default,
    async () => (await import("../features/notification/messages/es.json")).default,
    async () => (await import("../features/organizations/messages/es.json")).default,
    async () => (await import("../features/billing/messages/es.json")).default,
    async () => (await import("../features/credits/messages/es.json")).default,
    async () => (await import("../features/metrics/messages/es.json")).default,
    async () => (await import("../features/notices/messages/es.json")).default,
    async () => (await import("../features/legal/messages/es.json")).default,
    async () => (await import("../features/branding/messages/es.json")).default,
    async () => (await import("../features/agency/messages/es.json")).default,
  ],
};
