import type { CompaniesMock } from "./companies";
import type { Plan } from "./plans";
import { tenancyState } from "./tenancy-state";

/**
 * Whether what a company has fits a plan, as backend 2.1p works it out (ADR 0031): `GET /me/subscription/fit`, the
 * `over` of a quote and the `409 plan_over_limit` of a voluntary move. Only two limits count what exists: `members`
 * (active members plus pending invitations; a plan without the limit has no cap) and `client_workspaces` (the
 * workspaces an agency owns that are not paused, handed over or closed; a plan without the limit allows none). The
 * quotas of a period never count. `enforce` is what the backend does when the plan shrank anyway (a cancel that ended,
 * an expiry): it pauses what does not fit, in the backend's order. Test-only.
 */

/** One limit a plan would break (`PlanFitOver`). */
export interface FitOver {
  metric: string;
  limit: number;
  used: number;
  members?: number;
  invitations?: number;
}

type Store = CompaniesMock["store"];

const pendingOf = (store: Store, organizationId: string) =>
  store
    .invitations()
    .filter((item) => item.organizationId === organizationId && store.statusOf(item) === "pending");

/** The client workspaces that count against the plan of an agency, the newest last. */
export const liveWorkspaces = (store: Store, agencyId: string) =>
  store
    .all()
    .filter(
      (item) =>
        item.parentId === agencyId &&
        item.transferred !== true &&
        item.paused !== true &&
        item.status !== "closed",
    );

/** The people who take a seat of a company: its active members and the invitations that wait. */
export function peopleOf(store: Store, organizationId: string) {
  const members = store.countMembers(organizationId);
  const invitations = pendingOf(store, organizationId).length;
  return { members, invitations, used: members + invitations };
}

/**
 * What the company has over the limits of `plan`; empty when it fits (and for an owner that is not a company). `bought`:
 * the seats of a plan paid per person, which take the place of the `members` written in the plan (backend 2.1r).
 */
export function overOf(
  store: Store,
  organizationId: string | null,
  plan: Plan,
  bought: number | null = null,
): FitOver[] {
  const company = organizationId === null ? undefined : store.company(organizationId);
  if (organizationId === null || company === undefined) return [];
  const out: FitOver[] = [];
  const seats = bought ?? plan.limits.members;
  if (seats !== undefined) {
    const people = peopleOf(store, organizationId);
    if (people.used > seats) out.push({ metric: "members", limit: seats, ...people });
  }
  if (tenancyState.subAccounts && (company.parentId ?? null) === null) {
    const used = liveWorkspaces(store, organizationId).length;
    const limit = plan.limits.client_workspaces ?? 0;
    if (used > limit) out.push({ metric: "client_workspaces", limit, used });
  }
  return out;
}

/** What `enforce` paused: the sessions of these people and of these workspaces end. */
export interface Enforced {
  invitations: number;
  members: { email: string; organizationId: string }[];
  workspaces: string[];
}

/**
 * The plan of `organizationId` became `plan` and what does not fit is paused: the newest pending invitations are
 * canceled first, then the members who joined last are suspended (never an owner; `suspended_reason: plan_limit`),
 * then the newest client workspaces are paused (`paused_reason: plan_limit`). Nothing is deleted.
 */
export function enforce(store: Store, organizationId: string, plan: Plan): Enforced {
  const done: Enforced = { invitations: 0, members: [], workspaces: [] };
  for (const item of overOf(store, organizationId, plan)) {
    let excess = item.used - item.limit;
    if (item.metric === "members") {
      const invitations = pendingOf(store, organizationId).sort((a, b) => b.id - a.id);
      for (const invitation of invitations) {
        if (excess <= 0) break;
        invitation.canceled = true;
        done.invitations += 1;
        excess -= 1;
      }
      const members = store
        .members()
        .filter(
          (member) =>
            member.organizationId === organizationId &&
            member.status === "active" &&
            member.role !== "owner",
        )
        .sort((a, b) => b.createdDate.localeCompare(a.createdDate) || b.id - a.id);
      for (const member of members) {
        if (excess <= 0) break;
        member.status = "suspended";
        member.suspendedReason = "plan_limit";
        done.members.push({ email: member.email, organizationId });
        excess -= 1;
      }
    }
    if (item.metric === "client_workspaces") {
      const workspaces = liveWorkspaces(store, organizationId).reverse();
      for (const workspace of workspaces) {
        if (excess <= 0) break;
        workspace.paused = true;
        workspace.pausedReason = "plan_limit";
        done.workspaces.push(workspace.id);
        excess -= 1;
      }
    }
  }
  return done;
}
