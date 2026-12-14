/**
 * The views of the AI screens (phase 3) and the rules that need no network: the state of each piece, the caps of the
 * company, its roles and its people, and how much of a cap is used. Pure; the DAL fills these views from the backend.
 */

/** What a person finds of one piece of the AI (`GET /ai/features`). */
export type PieceState = "on" | "off" | "not_in_plan";

export interface AiFeaturesView {
  plan: string | null;
  /** chat, attachments, agents, complete, search, share, feedback and sources. */
  pieces: Readonly<Record<string, PieceState>>;
  /** hybrid: by meaning and by words; keywords: by words only. */
  searchMode: "hybrid" | "keywords";
  /** The pieces a plan has to include (each one is the plan feature `ai_<piece>`). */
  byPlan: readonly string[];
  /** packs: a free plan uses the paid models only with bought credits; never: only the free models. */
  freePlanPaidModels: "packs" | "never";
}

/** A level of AI and whether this company may use it now (`GET /ai/tiers`). */
export interface TierView {
  tier: string;
  available: boolean;
  /** not_in_plan, paused, not_configured or needs_pack; `null` when it is available. */
  reason: string | null;
}

export interface RoleCapView {
  code: string;
  name: string;
  level: number;
  /** Credits per person each month; 0 = no AI; `null` = no cap. */
  monthlyCredits: number | null;
}

export interface PersonCapView {
  userId: string;
  name: string;
  email: string;
  roleCode: string;
  monthlyCredits: number;
  used: number;
}

/** `GET /me/credits/caps`. `wallet`, `roles` and `people` only for who manages the billing. */
export interface CapsView {
  enabled: boolean;
  /** `2026-12`: calendar months, UTC. */
  month: string;
  resetsAt: string;
  mine: { limit: number | null; source: string | null; used: number };
  wallet: { limit: number | null; used: number } | null;
  roles: readonly RoleCapView[] | null;
  people: readonly PersonCapView[] | null;
}

/** What is chosen when the credits run out (`GET /me/credits/auto-pay`), summed up for the company screen. */
export interface AutoPayView {
  /** top_up: a pack is bought by itself; overage: used now and paid at the end of the month; null: none. */
  mode: "top_up" | "overage" | null;
  active: boolean;
  paused: boolean;
  packId: number | null;
  threshold: number;
  maxPerMonth: number;
  overageLimit: number;
  topUpAvailable: boolean;
  overageAvailable: boolean;
  card: { brand: string | null; last4: string | null } | null;
}

/** One cap and the scope the backend saves it with (`PUT /me/credits/caps`). */
export interface CapChange {
  scope: "wallet" | "role" | "user";
  subject: string | null;
  monthlyCredits: number | null;
}

/** The largest cap a person may type: the backend keeps it in an INT. */
export const CAP_MAX = 2_147_483_647;

/**
 * A cap typed as text: empty removes it (`null`), a whole number sets it, anything else is not valid (`undefined`).
 * 0 is a real value: no AI at all. Thousands may be grouped by three, with the separator of any language.
 */
export function readCap(text: string): number | null | undefined {
  const value = text.trim();
  if (value === "") return null;
  // Digits, or digits grouped by three ("1.500", "2,000", "1 500"); "1.5" is a decimal and is refused
  if (!/^(\d{1,10}|\d{1,3}([.,\s]\d{3})+)$/.test(value)) return undefined;
  const number = Number(value.replace(/[.,\s]/g, ""));
  return number <= CAP_MAX ? number : undefined;
}

/** How much of a cap is used, from 0 to 1 (more than the cap is 1); `null` without a cap. */
export function usedShare(used: number, limit: number | null): number | null {
  if (limit === null) return null;
  if (limit <= 0) return used > 0 ? 1 : 0;
  return Math.min(1, Math.max(0, used / limit));
}

/** The tone of a bar: calm, close to the cap (80 %) or at it. */
export function capTone(share: number | null): "ok" | "near" | "full" {
  if (share === null || share < 0.8) return "ok";
  return share >= 1 ? "full" : "near";
}

/** The members a new exception may be for: below my level (the backend says which roles), without an exception yet. */
export function exceptionCandidates<T extends { id: string; roleCode: string | null }>(
  members: readonly T[],
  caps: Pick<CapsView, "roles" | "people">,
): T[] {
  const roles = new Set((caps.roles ?? []).map((role) => role.code));
  const taken = new Set((caps.people ?? []).map((person) => person.userId));
  return members.filter(
    (member) => member.roleCode !== null && roles.has(member.roleCode) && !taken.has(member.id),
  );
}

/** The level the company may use at most: advanced when it is available. */
export const advancedOf = (tiers: readonly TierView[]): TierView | null =>
  tiers.find((tier) => tier.tier === "advanced") ?? null;
