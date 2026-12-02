import { z } from "zod";

/**
 * Password policy of the backend (`GET /auth/password-policy`). The checklist shows only the rules it turns on. The
 * answer of the backend is the authority: the blocklist and the personal-data rules can only be checked there.
 */
export interface PasswordPolicy {
  minLength: number;
  maxLength: number;
  requireLowercase: boolean;
  requireUppercase: boolean;
  requireDigit: boolean;
  requireSymbol: boolean;
  blocksPersonalInfo: boolean;
  blocksCommonPasswords: boolean;
}

/** What the web assumes when the backend does not say (older backend, or it does not answer): the standard rule. */
export const DEFAULT_PASSWORD_POLICY: PasswordPolicy = {
  minLength: 8,
  maxLength: 128,
  requireLowercase: true,
  requireUppercase: true,
  requireDigit: true,
  requireSymbol: true,
  blocksPersonalInfo: false,
  blocksCommonPasswords: false,
};

export const policyWireSchema = z.object({
  min_length: z.number(),
  max_length: z.number(),
  require_lowercase: z.boolean(),
  require_uppercase: z.boolean(),
  require_digit: z.boolean(),
  require_symbol: z.boolean(),
  blocks_personal_info: z.boolean(),
  blocks_common_passwords: z.boolean(),
});

export const policyFromWire = (wire: z.infer<typeof policyWireSchema>): PasswordPolicy => ({
  minLength: wire.min_length,
  maxLength: wire.max_length,
  requireLowercase: wire.require_lowercase,
  requireUppercase: wire.require_uppercase,
  requireDigit: wire.require_digit,
  requireSymbol: wire.require_symbol,
  blocksPersonalInfo: wire.blocks_personal_info,
  blocksCommonPasswords: wire.blocks_common_passwords,
});

/** Rules the browser can tick while the person types. */
export type LiveRule = "length" | "upper" | "lower" | "number" | "symbol";

/** The live rules that the policy turns on, in the order of the checklist. */
export function liveRulesOf(policy: PasswordPolicy): LiveRule[] {
  return [
    "length",
    ...(policy.requireUppercase ? (["upper"] as const) : []),
    ...(policy.requireLowercase ? (["lower"] as const) : []),
    ...(policy.requireDigit ? (["number"] as const) : []),
    ...(policy.requireSymbol ? (["symbol"] as const) : []),
  ];
}

/** Which live rules a password already meets under a policy. */
export function policyChecks(password: string, policy: PasswordPolicy): Record<LiveRule, boolean> {
  const length = Array.from(password).length;
  return {
    length: length >= policy.minLength && length <= policy.maxLength,
    upper: /\p{Lu}/u.test(password),
    lower: /\p{Ll}/u.test(password),
    number: /\p{Nd}/u.test(password),
    symbol: /[^\p{L}\p{M}\p{Nd}\s]/u.test(password),
  };
}

export const isAllowedByPolicy = (password: string, policy: PasswordPolicy): boolean => {
  const checks = policyChecks(password, policy);
  return liveRulesOf(policy).every((rule) => checks[rule]);
};

/** Codes of the rules a refusal of the backend can carry. */
export const POLICY_RULE_CODES = [
  "too_short",
  "too_long",
  "missing_lowercase",
  "missing_uppercase",
  "missing_digit",
  "missing_symbol",
  "contains_personal_info",
  "common_password",
  "custom_rule",
] as const;
export type PolicyRuleCode = (typeof POLICY_RULE_CODES)[number];

const refusalSchema = z.object({
  data: z.object({ field: z.literal("password"), rules: z.array(z.string()) }),
});

/** The failed rules of a policy refusal (400 with `data: { field: "password", rules }`), or null. */
export function failedRulesOf(body: unknown): PolicyRuleCode[] | null {
  const parsed = refusalSchema.safeParse(body);
  if (!parsed.success) return null;
  const known = parsed.data.data.rules.filter((rule): rule is PolicyRuleCode =>
    (POLICY_RULE_CODES as readonly string[]).includes(rule),
  );
  return known.length > 0 ? known : ["custom_rule"];
}

const reasonSchema = z.object({ data: z.object({ reason: z.string() }) });

/** The machine-readable reason of a refusal (`data: { reason }`), or null. Prefer it over comparing texts. */
export function reasonOf(body: unknown): string | null {
  const parsed = reasonSchema.safeParse(body);
  return parsed.success ? parsed.data.data.reason : null;
}
