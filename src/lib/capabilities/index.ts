import { z } from "zod";
import { resolveOAuthProviders } from "../config/oauth";
import type { FrontendConfig } from "../frontend-config/schema";
import { resolveLanguage } from "../i18n/languages";

export { resolveOAuthProviders };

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
  /** The zone of the dates people read (`PLANS.TIMEZONE`), also without billing. An older backend only says it in `billing`. */
  timezone: z.string().optional(),
  /** Backend 2.1j: what kind of SaaS this is and the live switches of `TENANCY` (spec 110, section 8). */
  saas: z
    .object({
      shape: z.enum(["personal", "team", "agency"]).optional(),
      signup_creates_organization: z.boolean().optional(),
      users_can_create_organizations: z.boolean().optional(),
      max_owned_organizations: z.number().int().min(0).optional(),
      seats: z.boolean().optional(),
      org_custom_roles: z.boolean().optional(),
      org_branding: z.enum(["off", "basic", "white_label"]).optional(),
      /** Backend 2.1q: a company may open the app on a domain of its own (part of the white label). */
      custom_domains: z.boolean().optional(),
      sub_accounts: z.boolean().optional(),
      sub_account_billing: z.enum(["parent", "each"]).optional(),
      support_access: z.enum(["off", "read", "write"]).optional(),
      support_session_minutes: z.number().int().positive().optional(),
    })
    .optional(),
  /** Backend 2.1k: `null` when the module billing is off; otherwise how the free trial asks for the card. */
  billing: z
    .object({
      /** The one currency of the project (`PAYMENTS.CURRENCY`): every plan price, pack of credits and amount coupon is in it. */
      currency: z
        .string()
        .regex(/^[A-Z]{3}$/)
        .optional(),
      trial_payment_method: z.enum(["end", "start"]).optional(),
      /** Backend 2.1v: the zone of the billing dates (`PLANS.TIMEZONE`), an IANA name: the emails and receipts use it. */
      timezone: z.string().optional(),
      /** Backend 2.1k2: days before the end of a period when whoever pays by hand is told to pay (0: no notice). */
      renewal_notice_days: z.number().int().min(0).optional(),
      /** Backend 2.1k2: how PayPal renews a plan while PayPal is on; `null`: PayPal is off. */
      paypal_renewal: z.enum(["manual", "automatic"]).nullable().optional(),
      /** Backend 2.1o: the reasons a customer may give when canceling (the one list of the backend). */
      cancel_reasons: z.array(z.string()).nullable().optional(),
      /** The receipt of a payment made by hand: the largest file and the types the backend accepts. */
      proof_max_bytes: z.number().int().positive().optional(),
      proof_types: z.array(z.string()).optional(),
      /** Backend 2.1x: some active provider can save a payment method now (the "Payment methods" tab). */
      payment_methods: z.boolean().optional(),
      /** Backend 2.1x: the wallets the card element of Stripe can offer (`apple_pay`, `google_pay`); empty: none. */
      wallets: z.array(z.string()).optional(),
    })
    .nullable()
    .optional(),
  /** Backend 2.1k4: the consents the sign-up form must ask, each at its current version (an empty list: none). */
  required_consents: z.array(z.object({ type: z.string(), version: z.string() })).optional(),
  sessions: z
    .object({ max_per_user: z.number().optional(), on_limit: z.string().optional() })
    .optional(),
  news_emails: z.boolean().optional(),
  /** Backend 2.5: the application asks who wants its news (the box of the sign-up, and once to who was never asked). */
  newsletter: z.boolean().optional(),
  /** Backend 2.2: the module of the contacts of the landing is on (`POST /leads`). Missing: it is not there. */
  leads: z.boolean().optional(),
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
  /** Optional allow-list of the environment: with one, only the providers of the backend that are also in it. */
  allowedProviders: readonly string[] | null = null,
): FeatureFlags {
  const switchedOn = (setting: boolean | "auto", offered: boolean | undefined): boolean =>
    setting !== false && offered !== false;
  const providers = resolveOAuthProviders(capabilities?.oauth_providers, allowedProviders);
  const social = switchedOn(features.SOCIAL_SIGN_IN, providers.length > 0);
  return {
    REGISTRATION: switchedOn(features.REGISTRATION, capabilities?.registration),
    PASSWORD_RECOVERY: switchedOn(features.PASSWORD_RECOVERY, capabilities?.password_recovery),
    TWO_FACTOR: switchedOn(features.TWO_FACTOR, capabilities?.two_factor),
    SOCIAL_SIGN_IN: social,
    NEWS_PREFERENCES: switchedOn(features.NEWS_PREFERENCES, capabilities?.news_emails),
    SESSIONS_PAGE: features.SESSIONS_PAGE,
    PRIVACY_PAGE: features.PRIVACY_PAGE,
    oauthProviders: social ? providers : [],
  };
}

/**
 * The same at the own domain of a company: a sign-in provider sends people back only to the main address, so none is
 * offered, and nobody creates an account there without an invitation.
 */
export const featuresAtCompany = (features: FeatureFlags, invited: boolean): FeatureFlags => ({
  ...features,
  SOCIAL_SIGN_IN: false,
  oauthProviders: [],
  REGISTRATION: features.REGISTRATION && invited,
});

export type SaasShape = "personal" | "team" | "agency";

/** What the web follows about the kind of SaaS (spec 110, section 8). The backend decides; the file only fills the gap. */
export interface SaasFlags {
  shape: SaasShape;
  /** The shape has companies: the Organization area, the switcher and the "create your company" step. */
  companies: boolean;
  /** After sign-up the web asks for the name of the company (an invitation skips the step). */
  signupCreatesCompany: boolean;
  /** Anyone may start their own company (`TENANCY.USERS_CAN_CREATE_ORGANIZATIONS`). */
  usersCanCreateCompanies: boolean;
  /** Most companies one person may own; 0 means no limit. */
  maxOwnedCompanies: number;
  seats: boolean;
  customRoles: boolean;
  branding: "off" | "basic" | "white_label";
  /** Agency shape: a company may have client workspaces (`TENANCY.SUB_ACCOUNTS`); off, nothing of it exists. */
  subAccounts: boolean;
  /** Who pays the client workspaces (`TENANCY.SUB_ACCOUNT_BILLING`): the agency (`parent`) or each one (`each`). */
  subAccountBilling: "parent" | "each";
  /** What the platform may do on a support visit (`TENANCY.SUPPORT_ACCESS`); `off`: no button, banner or visits list. */
  supportAccess: "off" | "read" | "write";
  /** How long a support visit lasts at most (`TENANCY.SUPPORT_SESSION_MINUTES`; 60, the backend default, when it does not say). */
  supportMinutes: number;
}

/**
 * The shape comes from `saas.shape` of `GET /app/capabilities`; when the backend does not say (an older one, or no
 * answer) `SAAS.SHAPE` of the configuration decides, and `auto` falls back to the mode of the tenancy. The switches are
 * always the backend's: without them the safe default is "off", and every request is judged by the backend anyway.
 */
export function resolveSaas(
  setting: "auto" | "personal" | "team",
  capabilities: Capabilities | null,
): SaasFlags {
  const saas = capabilities?.saas;
  const fallback: SaasShape =
    setting !== "auto" ? setting : capabilities?.tenancy === "multi" ? "team" : "personal";
  const shape = saas?.shape ?? fallback;
  return {
    shape,
    companies: shape !== "personal",
    signupCreatesCompany: saas?.signup_creates_organization ?? shape !== "personal",
    usersCanCreateCompanies: saas?.users_can_create_organizations ?? shape !== "personal",
    maxOwnedCompanies: saas?.max_owned_organizations ?? 0,
    seats: saas?.seats ?? false,
    customRoles: saas?.org_custom_roles ?? false,
    branding: saas?.org_branding ?? "off",
    subAccounts: saas?.sub_accounts ?? false,
    subAccountBilling: saas?.sub_account_billing ?? "parent",
    supportAccess: saas?.support_access ?? "off",
    supportMinutes: saas?.support_session_minutes ?? 60,
  };
}

/**
 * The time zone this web writes its dates in: the one of the backend, so a period does not end one day on the screen and
 * another one in the email. `undefined` (an older backend without billing, a name this server does not know): the zone of
 * the server.
 */
export function resolveTimeZone(capabilities: Capabilities | null): string | undefined {
  const zone = capabilities?.timezone ?? capabilities?.billing?.timezone;
  if (zone == null) return undefined;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: zone }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}

/** When the card of a free trial is asked (`PLANS.TRIAL_PAYMENT_METHOD` of the backend, one switch for the whole SaaS). */
export type TrialPaymentMethod = "start" | "end";

/** What the web follows about billing (the plans, the prices and, later, the subscription). */
export interface BillingFlags {
  /** The module billing is on: without it there is no price page, no plans screen and no link to them. */
  available: boolean;
  /**
   * The one currency of the project (`billing.currency`): the forms of the platform show it and the actions send it; nobody
   * chooses another one. When the backend did not say, `USD`, the default of `PAYMENTS.CURRENCY`.
   */
  currency: string;
  /** `"start"`: the card is asked when the trial starts. `"end"` (the backend default): no card until the trial ends. */
  trialPaymentMethod: TrialPaymentMethod;
  /** Days before a period ends when whoever pays by hand is told to pay; 0: no notice. */
  renewalNoticeDays: number;
  /** The reasons of the cancel form, in the order of the backend (`billing.cancel_reasons`); empty: no reason is offered. */
  cancelReasons: readonly string[];
  /** The largest receipt, in bytes, and its types (`billing.proof_max_bytes`, `billing.proof_types`), with defaults. */
  proofMaxBytes: number | null;
  proofTypes: readonly string[] | null;
  /** Saved payment methods can be listed and added (backend 2.1x `billing.payment_methods`). */
  paymentMethods: boolean;
  /** The wallets the card element offers where the device has them (Apple Pay, Google Pay); empty: none. */
  wallets: readonly string[];
}

/**
 * `billing` is `null` when the backend has no billing module: the web shows nothing about prices. When the backend did
 * not say (an older one, or no answer) billing is taken as present: the backend still judges every request.
 */
export function resolveBilling(capabilities: Capabilities | null): BillingFlags {
  const billing = capabilities?.billing;
  return {
    available: billing !== null,
    currency: billing?.currency ?? "USD",
    trialPaymentMethod: billing?.trial_payment_method ?? "end",
    renewalNoticeDays: billing?.renewal_notice_days ?? 7,
    cancelReasons: billing?.cancel_reasons ?? [],
    proofMaxBytes: billing?.proof_max_bytes ?? null,
    proofTypes: billing?.proof_types ?? null,
    paymentMethods: billing?.payment_methods === true,
    wallets: billing?.wallets ?? [],
  };
}

/** A consent the person must accept: its type (`terms`, `privacy`...) and the version of the text now in force. */
export interface RequiredConsent {
  type: string;
  version: string;
}

/**
 * What the sign-up asks (`required_consents` of the capabilities). Empty when the project asks none, or when the backend
 * did not say: then the form is the plain one and the backend still judges the request.
 */
export function resolveRequiredConsents(capabilities: Capabilities | null): RequiredConsent[] {
  return capabilities?.required_consents ?? [];
}

/**
 * Whether the forms ask for the news (`newsletter` of the capabilities). Not where the switch of the news is hidden
 * (`FEATURES.NEWS_PREFERENCES`): a person could say yes and not find where to change it.
 */
export function asksForNews(
  capabilities: Capabilities | null,
  features: Pick<FeatureFlags, "NEWS_PREFERENCES">,
): boolean {
  return capabilities?.newsletter === true && features.NEWS_PREFERENCES;
}

/**
 * The languages a picker offers: the ones of the project (`I18N.LOCALES`) that the backend also speaks (`languages` of
 * the capabilities), so the emails and the receipts of a person come in the language they chose. When the backend did not
 * say, or the two lists have nothing in common (a mistake that `config check` reports), the ones of the project.
 */
export function resolveLocales<T extends string>(
  locales: readonly T[],
  capabilities: Capabilities | null,
): readonly T[] {
  const offered = capabilities?.languages?.map((code) => resolveLanguage(code) ?? code);
  const both = locales.filter((locale) => offered?.includes(locale) === true);
  return both.length > 0 ? both : locales;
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
  config: Pick<FrontendConfig, "FEATURES" | "I18N"> & Partial<Pick<FrontendConfig, "SAAS">>,
  capabilities: Capabilities,
): CapabilityWarning[] {
  const warnings: CapabilityWarning[] = [];
  const asked = config.SAAS?.SHAPE;
  const offered = capabilities.saas?.shape;
  if (asked !== undefined && asked !== "auto" && offered !== undefined && asked !== offered) {
    warnings.push({
      path: "SAAS.SHAPE",
      problem: `is "${asked}" but the backend says "${offered}"; the backend wins`,
    });
  }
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
