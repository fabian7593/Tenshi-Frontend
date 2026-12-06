import type { ConfigProblem } from "./schema";

const emptyToUndefined = (value: string | undefined): string | undefined =>
  value === undefined || value.trim() === "" ? undefined : value.trim();

/**
 * What a name of a login provider looks like: the same rule the backend applies when a project registers one
 * (2 to 30 characters: `a-z`, `0-9`, `_` and `-`, starting with a letter or a digit).
 */
export const OAUTH_PROVIDER_NAME = /^[a-z0-9][a-z0-9_-]{1,29}$/;

/** Names the backend keeps for its own routes: a provider can never be called like this. */
export const RESERVED_OAUTH_NAMES: readonly string[] = [
  "identities",
  "exchange",
  "link",
  "start",
  "callback",
  "confirm",
  "unlink",
];

/** True for a name that can be a provider: the pattern, and not a reserved word. */
export const isOAuthProviderName = (value: unknown): value is string =>
  typeof value === "string" &&
  OAUTH_PROVIDER_NAME.test(value) &&
  !RESERVED_OAUTH_NAMES.includes(value);

/**
 * `TENSHI_FRONTEND_OAUTH_PROVIDERS` (optional): a comma list that only narrows what the backend offers. `null` means
 * "no list": the web shows every provider of `GET /app/capabilities`. A name that is not a valid provider name is a
 * problem of the configuration (the value is never written in it).
 */
export function checkOAuthProviders(
  raw: string | undefined,
  problems: ConfigProblem[],
): readonly string[] | null {
  const value = emptyToUndefined(raw);
  if (value === undefined) return null;
  const names = [...new Set(value.split(",").map((item) => item.trim().toLowerCase()))].filter(
    (item) => item !== "",
  );
  const valid = names.filter(isOAuthProviderName);
  if (valid.length !== names.length) {
    problems.push({
      name: "TENSHI_FRONTEND_OAUTH_PROVIDERS",
      problem: "must be a comma list of provider names (a-z, 0-9, _ and -; 2 to 30 characters)",
    });
  }
  return valid;
}

/**
 * The providers to show: the ones the backend lists (`oauth_providers`), only valid names, each once; with an
 * allow-list, only the ones in both. When the backend says nothing (an older one, or no answer) only a list of the
 * configuration can be used. A name that is not in the result never becomes an address.
 */
export function resolveOAuthProviders(
  offered: readonly string[] | undefined,
  allowed: readonly string[] | null,
): string[] {
  const source = offered ?? allowed ?? [];
  const names = [...new Set(source.filter(isOAuthProviderName))];
  return allowed === null ? names : names.filter((name) => allowed.includes(name));
}

/** The label of a provider that has no text in the messages: its name with a capital letter. */
export const capitalizeProvider = (name: string): string =>
  name === "" ? name : `${name.charAt(0).toUpperCase()}${name.slice(1)}`;

/** Paths a social sign-in may come back to (closed list): the pages that show its buttons. */
export const OAUTH_RETURN_PATHS = ["/sign-in", "/register", "/welcome"] as const;
export type OAuthReturnPath = (typeof OAUTH_RETURN_PATHS)[number];

/** A path of the closed list, or null. Nothing that comes from the browser is ever turned into an address. */
export const oauthReturnPath = (raw: string | null | undefined): OAuthReturnPath | null =>
  OAUTH_RETURN_PATHS.find((path) => path === raw) ?? null;

/** Codes of the social sign-in with a text of their own (closed list; the rest use the generic text). */
export const OAUTH_ERROR_CODES = [
  "access_denied",
  "email_missing",
  "email_not_verified",
  "signup_disabled",
  "identity_in_use",
  "provider_already_linked",
  "account_disabled",
  "link_session_mismatch",
  "invalid_code",
  "not_configured",
  "disabled",
  "unknown_provider",
] as const;
export type OAuthErrorCode = (typeof OAUTH_ERROR_CODES)[number];

/** What `?error=` / `?oauth=` / `data.reason` says, reduced to the closed list; anything else is `generic`. */
export function oauthErrorCode(raw: string | null | undefined): OAuthErrorCode | "generic" {
  return OAUTH_ERROR_CODES.find((code) => code === raw) ?? "generic";
}
