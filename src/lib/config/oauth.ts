import type { ConfigProblem } from "./schema";

const emptyToUndefined = (value: string | undefined): string | undefined =>
  value === undefined || value.trim() === "" ? undefined : value.trim();

/** Providers the web knows how to start (the backend decides which ones really work). */
export const OAUTH_PROVIDERS = ["google", "github", "linkedin"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];

export function checkOAuthProviders(
  raw: string | undefined,
  problems: ConfigProblem[],
): OAuthProvider[] {
  const value = emptyToUndefined(raw);
  if (value === undefined) return [];
  const names = [...new Set(value.split(",").map((item) => item.trim().toLowerCase()))].filter(
    (item) => item !== "",
  );
  const known = names.filter((item): item is OAuthProvider =>
    (OAUTH_PROVIDERS as readonly string[]).includes(item),
  );
  if (known.length !== names.length) {
    problems.push({
      name: "TENSHI_FRONTEND_OAUTH_PROVIDERS",
      problem: `must be a comma list of: ${OAUTH_PROVIDERS.join(", ")}`,
    });
  }
  return known;
}
