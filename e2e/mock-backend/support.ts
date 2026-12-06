import type { Reply } from "./platform";

/**
 * The support visits of the mock backend, as the platform console of Tenshi 2.1 has them: what the project allows (`TENANCY.SUPPORT_ACCESS`),
 * a clock the tests can move forward, and the table of visits that the company reads. Test-only; `reset` rebuilds it.
 */
export type SupportAccess = "off" | "read" | "write";

export interface Visit {
  id: string;
  organizationId: string;
  userEmail: string;
  userName: string;
  reason: string;
  mode: "read" | "write";
  startedAt: number;
  endsAt: number;
  endedAt: number | null;
}

/** `TENANCY.SUPPORT_SESSION_MINUTES`. */
export const VISIT_MINUTES = 60;

const iso = (ms: number): string => new Date(ms).toISOString();

/** What the project allows (`saas.support_access` of the capabilities); shared with the capabilities route. */
let access: SupportAccess = "read";
export const supportAccess = (): SupportAccess => access;

export function createSupportMock() {
  let offset = 0;
  let visits: Visit[] = [];
  let nextId = 1;

  const now = (): number => Date.now() + offset;

  return {
    reset(): void {
      access = "read";
      offset = 0;
      visits = [];
      nextId = 1;
    },
    now,
    access: (): SupportAccess => access,
    /** Test control: what the project allows, and minutes to move the clock of the visits forward. */
    control(body: { access?: unknown; advance_minutes?: unknown }): {
      access: SupportAccess;
      offset: number;
    } {
      if (body.access === "off" || body.access === "read" || body.access === "write")
        access = body.access;
      if (typeof body.advance_minutes === "number") offset += body.advance_minutes * 60_000;
      return { access, offset };
    },
    /** A visit is over when its time ran out, the project turned support off, or somebody ended it. */
    isOver(visit: Visit): boolean {
      return visit.endedAt !== null || access === "off" || now() >= visit.endsAt;
    },
    find: (id: string): Visit | undefined => visits.find((visit) => visit.id === id),
    /** The mode a visit works in now: `write` only while the project still allows it. */
    modeOf: (visit: Visit): "read" | "write" =>
      visit.mode === "write" && access === "write" ? "write" : "read",
    begin(input: {
      organizationId: string;
      userEmail: string;
      userName: string;
      reason: string;
    }): Visit {
      // One open visit at a time: a new one ends the old one
      for (const visit of visits)
        if (visit.userEmail === input.userEmail && visit.endedAt === null) visit.endedAt = now();
      const visit: Visit = {
        id: String(nextId),
        ...input,
        mode: access === "write" ? "write" : "read",
        startedAt: now(),
        endsAt: now() + VISIT_MINUTES * 60_000,
        endedAt: null,
      };
      nextId += 1;
      visits.push(visit);
      return visit;
    },
    end(visit: Visit): void {
      if (visit.endedAt === null) visit.endedAt = Math.min(now(), visit.endsAt);
    },
    /** Ends the open visits inside a company (it was suspended or closed). */
    endIn(organizationId: string): void {
      for (const visit of visits)
        if (visit.organizationId === organizationId && visit.endedAt === null)
          visit.endedAt = now();
    },
    /** `GET /organization/support_visits`: the newest first, paged. */
    list(organizationId: string, page: number, size: number): Reply {
      const own = visits
        .filter((visit) => visit.organizationId === organizationId)
        .sort((a, b) => b.startedAt - a.startedAt);
      const rows = own.slice((page - 1) * size, page * size).map((visit) => ({
        id: visit.id,
        organization_id: visit.organizationId,
        user_name: visit.userName,
        reason: visit.reason,
        mode: visit.mode,
        started_at: iso(visit.startedAt),
        ends_at: iso(visit.endsAt),
        ended_at: visit.endedAt === null ? null : iso(visit.endedAt),
      }));
      return {
        status: 200,
        body: {
          status: { id: 1, message: "Success", http_code: 200 },
          data: rows,
          info: "Who entered the active company as support",
          pagination: {
            total: own.length,
            page,
            size,
            total_pages: Math.max(1, Math.ceil(own.length / size)),
          },
        },
      };
    },
    iso,
  };
}

export type SupportMock = ReturnType<typeof createSupportMock>;
