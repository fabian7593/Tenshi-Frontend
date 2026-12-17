import type { Reply } from "./platform";

/**
 * Step 6b, the schedules in the mock backend (backend 3.1.26): what each person left to run by itself. The tasks are the
 * ones of the app (`ai-tasks.ts`) and the dashboards the ones of the app (`reports-data.ts`). A run by hand is in line the
 * first time it is asked and finished the second one, as the queue does it. `/__schedules` turns the module on (off by
 * default, so the other suites see the app without it) and may say how the next run ends. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY schedules",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, data: unknown = null): Reply => ({
  status,
  body: envelope(status, "Refused", data),
});

const TITLES: Record<string, string> = {
  "task:team-summary": "My team at a glance",
  "task:invite-person": "Invite a person",
  "task:write-email": "Write an email",
  "dashboard:team": "The team",
};
const MAX_CREDITS = 500;
const NEXT = "2030-01-07T14:00:00.000Z";
const RAN = "2029-12-31T14:00:00.000Z";

interface Run {
  id: string;
  status: string;
  reason: string | null;
  link: string | null;
  credits: number;
  by_hand: boolean;
  created_date: string;
  finished_date: string | null;
}
interface Schedule {
  id: string;
  owner: string;
  space: string | null;
  body: Record<string, unknown>;
  active: boolean;
  off_reason: string | null;
  runs: Run[];
}
interface Ending {
  status: string;
  reason: string | null;
}

/** Who asks, in the company entered. */
export interface ScheduleWho {
  email: string;
  organizationId: string | null;
}

export function createSchedulesMock(taskTitle: (id: string) => string | undefined) {
  /** The title of what is scheduled: one of the app, or a task somebody wrote. */
  const titleOf = (kind: unknown, id: unknown) =>
    TITLES[`${String(kind)}:${String(id)}`] ??
    (kind === "task" ? taskTitle(String(id)) : undefined);
  let on = false;
  let mine = 20;
  let next = 1;
  let ending: Ending = { status: "done", reason: null };
  const kept = new Map<string, Schedule>();

  const reset = () => {
    on = false;
    mine = 20;
    next = 1;
    ending = { status: "done", reason: null };
    kept.clear();
  };

  const shown = (schedule: Schedule) => {
    const { body } = schedule;
    return {
      id: schedule.id,
      kind: body.kind,
      target_id: body.target_id,
      title: titleOf(body.kind, body.target_id) ?? "Gone",
      options: body.options ?? {},
      frequency: body.frequency,
      days: body.days,
      time: body.time,
      time_zone: body.time_zone,
      max_credits: body.kind === "task" ? (body.max_credits ?? 50) : null,
      email: body.email,
      active: schedule.active,
      off_reason: schedule.off_reason,
      next_run_at: schedule.active ? NEXT : null,
      last: schedule.runs[0] ?? null,
    };
  };

  /** The queue moves one step each time somebody asks. */
  const move = (schedule: Schedule) => {
    const run = schedule.runs[0];
    if (run?.status !== "queued") return;
    run.status = ending.status;
    run.reason = ending.reason;
    run.credits = schedule.body.kind === "task" ? 3 : 0;
    run.link =
      ending.status === "failed"
        ? null
        : schedule.body.kind === "task"
          ? "/ai/chat/1"
          : `/reports/${String(schedule.body.target_id)}`;
  };

  const route = (
    method: string,
    path: string,
    body: Record<string, unknown>,
    who: ScheduleWho,
  ): Reply | null => {
    if (path !== "/schedules" && !path.startsWith("/schedules/")) return null;
    if (!on) return refuse(404);
    const own = [...kept.values()].filter(
      (schedule) => schedule.owner === who.email && schedule.space === who.organizationId,
    );
    if (path === "/schedules" && method === "GET")
      return ok({
        schedules: own.map(shown),
        kinds: [
          { kind: "task", spends: true, files: [] },
          { kind: "dashboard", spends: false, files: ["xlsx", "pdf", "pptx"] },
        ],
        limits: { mine, default_credits: 50, max_credits: MAX_CREDITS },
      });
    const save = (id: string): Reply => {
      if (titleOf(body.kind, body.target_id) === undefined) return refuse(404);
      const before = kept.get(id);
      const schedule: Schedule = {
        id,
        owner: who.email,
        space: who.organizationId,
        body,
        active: before?.active ?? true,
        off_reason: before?.off_reason ?? null,
        runs: before?.runs ?? [],
      };
      kept.set(id, schedule);
      return ok(shown(schedule));
    };
    if (path === "/schedules" && method === "POST") {
      if (own.length >= mine) return refuse(409, { reason: "too_many_schedules", max: mine });
      return save(String(next++));
    }
    const [, , id = "", action] = path.split("/");
    const found = own.find((schedule) => schedule.id === id);
    if (found === undefined) return refuse(404);
    if (action === undefined && method === "PUT") return save(id);
    if (action === undefined && method === "DELETE") {
      kept.delete(id);
      return ok({ id });
    }
    if (action === "active" && method === "PUT") {
      found.active = body.active === true;
      found.off_reason = null;
      return ok(shown(found));
    }
    if (action === "runs" && method === "GET") {
      move(found);
      return ok({ runs: found.runs });
    }
    if (action === "run" && method === "POST") {
      if (["queued", "waiting"].includes(found.runs[0]?.status ?? ""))
        return refuse(409, { reason: "schedule_open", link: found.runs[0]?.link ?? null });
      found.runs.unshift({
        id: String(found.runs.length + 1),
        status: "queued",
        reason: null,
        link: null,
        credits: 0,
        by_hand: true,
        created_date: RAN,
        finished_date: null,
      });
      return ok(shown(found));
    }
    return refuse(404);
  };

  /** `/__schedules { on, mine, ending, off }`: the module, the most of each person, how a run ends and one turned off. */
  const control = (body: Record<string, unknown>) => {
    if (typeof body.on === "boolean") on = body.on;
    if (typeof body.mine === "number") mine = body.mine;
    if (body.ending !== undefined) ending = body.ending as Ending;
    if (typeof body.off === "string")
      kept.forEach((schedule) => {
        schedule.active = false;
        schedule.off_reason = String(body.off);
      });
    return { schedules: [...kept.values()].map(({ owner, body: kind }) => ({ owner, ...kind })) };
  };

  return { reset, route, control, isOn: () => on };
}
