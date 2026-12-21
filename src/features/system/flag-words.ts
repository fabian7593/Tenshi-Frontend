/** One feature flag as the backend describes it (`GET /features/flags`), with role and plan names already in words. */
export interface FeatureFlag {
  name: string;
  /** The name the project gave it, in the language of the person; null without one. */
  label: string | null;
  description: string;
  reach: "off" | "everyone" | "some" | "plans_only";
  roles: string[];
  /** How many people were chosen by hand (never who). */
  people: number;
  percentage: number | null;
  plans: string[];
}

/** The pieces of the sentence that says who gets a flag; the screen turns each one into words. */
export type FlagPart =
  | { kind: "roles"; names: string[] }
  | { kind: "people"; count: number }
  | { kind: "percentage"; value: number }
  | { kind: "plans"; names: string[] };

/** Who gets [flag]: nobody, everyone, or the parts (roles, people, a share, plans) joined by "or". */
export function flagReach(
  flag: FeatureFlag,
): { kind: "off" } | { kind: "everyone" } | { kind: "some"; parts: FlagPart[] } {
  if (flag.reach === "off") return { kind: "off" };
  if (flag.reach === "everyone") return { kind: "everyone" };
  const parts: FlagPart[] = [];
  if (flag.roles.length > 0) parts.push({ kind: "roles", names: flag.roles });
  if (flag.people > 0) parts.push({ kind: "people", count: flag.people });
  if (flag.percentage !== null && flag.percentage > 0)
    parts.push({ kind: "percentage", value: flag.percentage });
  if (flag.plans.length > 0) parts.push({ kind: "plans", names: flag.plans });
  // "some" with nothing that reaches anyone (a share of 0 and no plan) is, in fact, nobody
  return parts.length === 0 ? { kind: "off" } : { kind: "some", parts };
}

/** The features the plans of the template sell: they have their own words (`system.flags.known.*`). */
const KNOWN_FLAGS = [
  "ai_advanced",
  "ai_agents",
  "ai_attachments",
  "ai_complete",
  "ai_search",
  "ai_share",
  "branding",
  "custom_domain",
  "customer_chat",
  "webhooks",
  "white_label",
] as const;
export const knownFlag = (name: string): (typeof KNOWN_FLAGS)[number] | null =>
  KNOWN_FLAGS.find((known) => known === name) ?? null;

/** "new_dashboard" -> "New dashboard": the name of a flag read as words. */
export function readableFlagName(name: string): string {
  const words = name
    .replace(/[_.-]+/g, " ")
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .trim()
    .toLowerCase();
  return words === "" ? name : words.charAt(0).toUpperCase() + words.slice(1);
}
