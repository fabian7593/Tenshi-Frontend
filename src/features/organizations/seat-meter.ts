/**
 * The seats of a company (spec 110, section 5). The backend counts the active members PLUS the pending invitations
 * against the seats of the plan (the limit `members`, or the ones bought when the plan is paid per person); the numbers
 * come from `GET /me/usage` (`seats`) and the web only reads them.
 */
export interface SeatUsage {
  /** Active members plus pending invitations, as the backend counts them. */
  used: number;
  /** `null`: the plan has no cap. */
  limit: number | null;
  /** The plan is paid per person: the way out of "full" is one more seat, not another plan. */
  perSeat?: boolean;
}

/**
 * `ok`: room left. `last`: one seat left. `full`: no seat, so inviting is off. `unlimited`: the plan has no cap.
 * `unknown`: the backend has no seat count for this company (seats off, or no plan limit), so nothing is drawn.
 */
export type SeatLevel = "ok" | "last" | "full" | "unlimited" | "unknown";

export function seatLevel(usage: SeatUsage | null): SeatLevel {
  if (usage === null) return "unknown";
  if (usage.limit === null) return "unlimited";
  const left = usage.limit - usage.used;
  if (left <= 0) return "full";
  return left === 1 ? "last" : "ok";
}

/** True when a new person can be invited: any level but `full`. */
export const canInviteMore = (usage: SeatUsage | null): boolean => seatLevel(usage) !== "full";

/** The two parts of the bar as percentages of the limit: the members and the invitations waiting. */
export function seatBar(
  usage: SeatUsage,
  invited: number | null,
): { members: number; invited: number } | null {
  const limit = usage.limit;
  if (limit === null || limit <= 0) return null;
  const waiting = invited === null ? 0 : Math.min(invited, usage.used);
  const percent = (value: number) => Math.min(100, Math.max(0, (value / limit) * 100));
  return { members: percent(usage.used - waiting), invited: percent(waiting) };
}

/** The active members: what the backend counts (`used`) minus the invitations waiting. `null` when either is unknown. */
export function memberCount(usage: SeatUsage | null, invited: number | null): number | null {
  return usage === null || invited === null ? null : Math.max(0, usage.used - invited);
}
