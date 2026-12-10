import { z } from "zod";

/**
 * Whether what a company has now fits a plan (backend 2.1p, ADR 0031). Two limits count what exists, not a quota of a
 * period: `members` (active members plus pending invitations) and `client_workspaces` (the workspaces an agency owns
 * that are not paused, handed over or closed). A voluntary move to a plan that does not fit is refused (`409
 * plan_over_limit`); a cancel never is, and what does not fit is paused instead. Like Vercel and Atlassian, the screen
 * asks first and says, one sentence per thing, what is over and where to fix it.
 */

/** One limit the plan would break: what it allows and what is active now. */
export interface PlanOver {
  metric: string;
  limit: number;
  used: number;
  /** Only for `members`: the active members and the pending invitations inside `used`. */
  members: number | null;
  invitations: number | null;
}

/** An item of `over` as the backend sends it (`GET /me/subscription/fit`, the quote and the `409`). */
export const overWire = z.object({
  metric: z.string(),
  limit: z.number().int(),
  used: z.number().int(),
  members: z.number().int().nullish(),
  invitations: z.number().int().nullish(),
});

export const toOver = (wire: z.infer<typeof overWire>): PlanOver => ({
  metric: wire.metric,
  limit: wire.limit,
  used: wire.used,
  members: wire.members ?? null,
  invitations: wire.invitations ?? null,
});

/** What is over a plan, by its code: a plan that fits (or was not asked about) is not in it. */
export type FitMap = Readonly<Record<string, readonly PlanOver[]>>;

/** How much has to go for the plan to fit (never below 0). */
export const excessOf = (over: Pick<PlanOver, "limit" | "used">): number =>
  Math.max(0, over.used - over.limit);

/** Where the person fixes a limit: the members, or the client workspaces of the agency. */
export function fixHref(metric: string): "/org/members" | "/org/clients" | null {
  if (metric === "members") return "/org/members";
  if (metric === "client_workspaces") return "/org/clients";
  return null;
}

/**
 * What a cancel to the default plan would pause, in the backend's order: the pending invitations go first (the newest;
 * they are canceled, an invitation is not data), then the last members who joined, then the newest client workspaces.
 */
export interface PausePreview {
  invitations: number;
  members: number;
  workspaces: number;
}

export function pausePreviewOf(over: readonly PlanOver[]): PausePreview {
  const preview: PausePreview = { invitations: 0, members: 0, workspaces: 0 };
  for (const item of over) {
    const excess = excessOf(item);
    if (item.metric === "members") {
      const invitations = Math.min(excess, Math.max(0, item.invitations ?? 0));
      preview.invitations += invitations;
      preview.members += excess - invitations;
    } else if (item.metric === "client_workspaces") preview.workspaces += excess;
  }
  return preview;
}

/** Nothing would be paused nor canceled. */
export const pausesNothing = (preview: PausePreview): boolean =>
  preview.invitations === 0 && preview.members === 0 && preview.workspaces === 0;

/** The part of a failed call this reads (described here: only the DAL imports the client of the backend). */
interface OverFailure {
  kind: string;
  status?: number | null;
  body?: unknown;
}

/** The `data.over` of a `409 plan_over_limit`, or `null` when the failure is something else. */
export function overOfError(error: OverFailure): PlanOver[] | null {
  if (error.kind !== "http" || error.status !== 409) return null;
  const body = error.body;
  if (typeof body !== "object" || body === null) return null;
  const parsed = z
    .object({ reason: z.literal("plan_over_limit"), over: z.array(overWire).default([]) })
    .safeParse((body as { data?: unknown }).data);
  return parsed.success ? parsed.data.over.map(toOver) : null;
}
