import { z } from "zod";
import type { FrontendConfig } from "../frontend-config/schema";

/**
 * What the backend offers (`GET /app/capabilities`, public, Tenshi 2.1) against what the project wants to show
 * (`FEATURES` of tenshi-frontend-config.json), specs/090-configuration-and-templates.md, section 2.
 * Pure module. The rule: a feature is visible only when the backend offers it AND the configuration allows it.
 */

/** `data` of `GET /app/capabilities`. Every field is optional: an older backend sends fewer. */
export const capabilitiesWireSchema = z.object({
  registration: z.boolean().optional(),
  require_email_confirmation: z.boolean().optional(),
  password_recovery: z.boolean().optional(),
  two_factor: z.boolean().optional(),
  oauth_providers: z.array(z.string()).optional(),
  tenancy: z.enum(["single", "multi"]).optional(),
  sessions: z
    .object({ max_per_user: z.number().optional(), on_limit: z.string().optional() })
    .optional(),
  news_emails: z.boolean().optional(),
  languages: z.array(z.string()).optional(),
  notifications: z
    .object({
      types: z.array(z.string()).optional(),
      email_templates: z.array(z.string()).optional(),
      languages: z.array(z.string()).optional(),
    })
    .optional(),
});
export type Capabilities = z.infer<typeof capabilitiesWireSchema>;

/** A list of strings at a dotted path of the capabilities (`notifications.languages`); empty when it is not there. */
export function capabilityList(capabilities: Capabilities | null, path: string): string[] {
  let node: unknown = capabilities;
  for (const key of path.split(".")) {
    if (typeof node !== "object" || node === null) return [];
    node = (node as Record<string, unknown>)[key];
  }
  return Array.isArray(node) ? node.filter((v): v is string => typeof v === "string") : [];
}

export interface FeatureFlags {
  REGISTRATION: boolean;
  PASSWORD_RECOVERY: boolean;
  TWO_FACTOR: boolean;
  SOCIAL_SIGN_IN: boolean;
  NEWS_PREFERENCES: boolean;
  SESSIONS_PAGE: boolean;
  PRIVACY_PAGE: boolean;
  /** Providers to show on the sign-in page (empty when SOCIAL_SIGN_IN is off). */
  oauthProviders: readonly string[];
}

type FeatureConfig = FrontendConfig["FEATURES"];

/**
 * `null` capabilities (an older backend, or no answer) mean "the backend did not say": the configuration decides and
 * the backend still judges every request. A missing field is treated the same way.
 */
export function resolveFeatures(
  features: FeatureConfig,
  capabilities: Capabilities | null,
  /** Providers the web is configured for (environment); the backend list narrows them when it sends one. */
  configuredProviders: readonly string[] = [],
): FeatureFlags {
  const allowed = (setting: boolean | "auto", offered: boolean | undefined): boolean =>
    setting !== false && offered !== false;
  const providers =
    capabilities?.oauth_providers === undefined
      ? configuredProviders
      : configuredProviders.filter((name) => capabilities.oauth_providers?.includes(name));
  const social = allowed(features.SOCIAL_SIGN_IN, providers.length > 0);
  return {
    REGISTRATION: allowed(features.REGISTRATION, capabilities?.registration),
    PASSWORD_RECOVERY: allowed(features.PASSWORD_RECOVERY, capabilities?.password_recovery),
    TWO_FACTOR: allowed(features.TWO_FACTOR, capabilities?.two_factor),
    SOCIAL_SIGN_IN: social,
    NEWS_PREFERENCES: allowed(features.NEWS_PREFERENCES, capabilities?.news_emails),
    SESSIONS_PAGE: features.SESSIONS_PAGE,
    PRIVACY_PAGE: features.PRIVACY_PAGE,
    oauthProviders: social ? providers : [],
  };
}

export interface CapabilityWarning {
  path: string;
  problem: string;
}

const OFFER_OF: Readonly<Record<string, keyof Capabilities>> = {
  REGISTRATION: "registration",
  PASSWORD_RECOVERY: "password_recovery",
  TWO_FACTOR: "two_factor",
  NEWS_PREFERENCES: "news_emails",
};

/** Things the configuration asks for that the backend does not have (`config check`, `doctor`). */
export function capabilityWarnings(
  config: Pick<FrontendConfig, "FEATURES" | "I18N">,
  capabilities: Capabilities,
): CapabilityWarning[] {
  const warnings: CapabilityWarning[] = [];
  for (const [feature, offer] of Object.entries(OFFER_OF)) {
    const setting = config.FEATURES[feature as keyof FeatureConfig];
    if (setting === true && capabilities[offer] === false) {
      warnings.push({
        path: `FEATURES.${feature}`,
        problem: "is true but the backend does not offer it; it will stay hidden",
      });
    }
  }
  if (
    config.FEATURES.SOCIAL_SIGN_IN === true &&
    capabilities.oauth_providers !== undefined &&
    capabilities.oauth_providers.length === 0
  ) {
    warnings.push({
      path: "FEATURES.SOCIAL_SIGN_IN",
      problem: "is true but the backend has no social providers; it will stay hidden",
    });
  }
  const missing = config.I18N.LOCALES.filter(
    (locale) => capabilities.languages?.includes(locale) === false,
  );
  if (capabilities.languages !== undefined && missing.length > 0) {
    warnings.push({
      path: "I18N.LOCALES",
      problem: `the backend does not offer ${missing.join(", ")}`,
    });
  }
  return warnings;
}
