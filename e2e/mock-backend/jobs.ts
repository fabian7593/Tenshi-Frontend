import { forbidden, ok, refuse } from "./companies";
import type { FeatureMock, FeatureMockCall } from "./feature-mocks";
import type { Reply } from "./platform";
import type { MockUser } from "./users";

/*
  Phase 4 (spec 130, d7): the tasks of the mock. `POST /__jobs` turns the queue on and seeds the tasks: each person sees
  the ones they started, in the company where they started them (`GET /me/jobs`); the super admin sees every job of the
  platform (`GET /jobs`), retries the failed ones and cancels the ones that did not start. Test-only.
*/

type State = "waiting" | "working" | "done" | "failed" | "canceled";

export interface MockJob {
  id: number;
  /** Who started it (email), or null: the platform. */
  owner: string | null;
  organizationId: string | null;
  organization: string | null;
  type: string;
  queue: string;
  status: string;
  state: State;
  kind: string;
  title: string | null;
  reason: string | null;
  result: { added: number; failed: number } | null;
  link: { kind: string; id: number } | null;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  created_date: string;
  finished_at: string | null;
}

const isSuper = (user: MockUser) => user.role.system_key === "super_admin";
const MIA = "mia.member@example.com";
const OLGA = "olga.owner@example.com";

const job = (id: number, change: Partial<MockJob>): MockJob => ({
  id,
  owner: null,
  organizationId: null,
  organization: null,
  type: "email.send",
  queue: "default",
  status: "pending",
  state: "waiting",
  kind: "task",
  title: null,
  reason: null,
  result: null,
  link: null,
  attempts: 0,
  max_attempts: 5,
  last_error: null,
  created_date: `2026-12-${String(10 + (id % 9)).padStart(2, "0")}T14:30:00.000Z`,
  finished_at: null,
  ...change,
});

/** A few tasks of the people of Acme, and the jobs of the platform around them. */
const seed = (): MockJob[] => [
  job(1, {
    owner: MIA,
    organizationId: "org-1",
    organization: "Acme Inc.",
    type: "import.run",
    queue: "imports",
    status: "succeeded",
    state: "done",
    kind: "import",
    title: "customers.csv",
    result: { added: 120, failed: 3 },
    link: { kind: "import", id: 701 },
    attempts: 1,
    finished_at: "2026-12-18T14:31:00.000Z",
  }),
  job(2, {
    owner: MIA,
    organizationId: "org-1",
    organization: "Acme Inc.",
    type: "import.run",
    queue: "imports",
    status: "running",
    state: "working",
    kind: "import",
    title: "products.csv",
    attempts: 1,
  }),
  job(3, {
    owner: OLGA,
    organizationId: "org-1",
    organization: "Acme Inc.",
    type: "import.run",
    queue: "imports",
    status: "dead",
    state: "failed",
    kind: "import",
    title: "old-list.csv",
    reason: "The file has no rows. Check that it is the right file.",
    attempts: 5,
    last_error: "Error: empty file",
  }),
  job(4, {
    owner: OLGA,
    organizationId: "org-2",
    organization: "Globex",
    type: "import.run",
    queue: "imports",
    status: "succeeded",
    state: "done",
    kind: "import",
    title: "globex-team.csv",
    result: { added: 8, failed: 0 },
    link: { kind: "import", id: 702 },
    attempts: 1,
  }),
  job(5, {
    type: "webhook.deliver",
    status: "dead",
    state: "failed",
    attempts: 5,
    last_error: "HTTP 500 from the receiver",
  }),
  job(6, { type: "email.send", status: "pending", state: "waiting" }),
];

/** One page of [rows], as the backend lists. */
function page(rows: readonly unknown[], query: URLSearchParams): Reply {
  const size = Math.min(100, Math.max(1, Number(query.get("size") ?? 20) || 20));
  const at = Math.max(1, Number(query.get("page") ?? 1) || 1);
  return {
    status: 200,
    body: {
      status: { id: 1, message: "Success", http_code: 200 },
      data: rows.slice((at - 1) * size, at * size),
      info: "Success",
      pagination: {
        total: rows.length,
        page: at,
        size,
        total_pages: Math.max(1, Math.ceil(rows.length / size)),
      },
    },
  };
}

const inState = (rows: MockJob[], call: FeatureMockCall) => {
  const state = call.query.get("state");
  return state === null ? rows : rows.filter((row) => row.state === state);
};

/** What a person sees of a task: no queue, no attempts, no technical error. */
const taskOf = (row: MockJob) => ({
  id: row.id,
  kind: row.kind,
  title: row.title,
  state: row.state,
  retrying: false,
  reason: row.reason,
  result: row.result,
  link: row.link,
  created_date: row.created_date,
  finished_at: row.finished_at,
});

const jobOf = (row: MockJob, people: (email: string) => string) => ({
  ...taskOf(row),
  type: row.type,
  queue: row.queue,
  status: row.status,
  attempts: row.attempts,
  max_attempts: row.max_attempts,
  last_error: row.last_error,
  started_by: row.owner === null ? null : people(row.owner),
  organization: row.organization,
});

export function createJobsMock(): FeatureMock {
  let on = false;
  let jobs = seed();

  return {
    control: "jobs",
    setup: (body) => {
      on = body.on !== false;
      if (Array.isArray(body.jobs)) jobs = body.jobs as MockJob[];
      return { ok: true, jobs };
    },
    reset: () => {
      on = false;
      jobs = seed();
    },
    modules: () => (on ? ["queue"] : []),
    permissions: (user, organizationId) =>
      on && isSuper(user) && organizationId === null
        ? [
            { key: "job.get_all", scope: "all" as const },
            { key: "job.update", scope: "all" as const },
          ]
        : [],
    route: (call, context) => {
      if (!on) return null;
      const { method, path } = call;
      const newest = (rows: MockJob[]) => [...rows].sort((a, b) => b.id - a.id);
      if (method === "GET" && path === "/me/jobs") {
        const mine = jobs.filter(
          (row) =>
            row.owner === context.user.email && row.organizationId === context.organizationId,
        );
        return page(newest(inState(mine, call)).map(taskOf), call.query);
      }
      const platform = isSuper(context.user) && context.organizationId === null;
      if (method === "GET" && path === "/jobs") {
        if (!platform) return forbidden();
        const name = (email: string) => email.split("@")[0]?.replace(".", " ") ?? email;
        return page(
          newest(inState(jobs, call)).map((row) => jobOf(row, name)),
          call.query,
        );
      }
      const change = method === "POST" ? /^\/jobs\/(\d+)\/(retry|cancel)$/.exec(path) : null;
      if (change === null) return null;
      if (!platform) return forbidden();
      const row = jobs.find((one) => one.id === Number(change[1]));
      if (row === undefined) return refuse(404, "not_found");
      if (change[2] === "retry") {
        if (row.status !== "dead" && row.status !== "failed") return refuse(409, "not_failed");
        Object.assign(row, { status: "pending", state: "waiting", attempts: 0, reason: null });
      } else {
        if (row.status !== "pending" && row.status !== "failed") return refuse(409, "started");
        Object.assign(row, { status: "canceled", state: "canceled" });
      }
      return ok({ id: row.id, status: row.status });
    },
  };
}
