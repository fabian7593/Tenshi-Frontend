import type { FeatureMock, FeatureMockCall } from "./feature-mocks";
import type { Reply } from "./platform";

/**
 * Phase 4 (spec 130): the Logs, Cache and Feature flags screens in the mock backend. `POST /__system` turns them on
 * for a test (`{ on, driver }`) and answers what was cleared. Off by default. Only the super admin holds
 * `log.get_all`, `cache.read`, `cache.clear` and `module.read`; anybody else gets 403, as the backend answers.
 * Test-only.
 */

interface Log {
  id: number;
  created_date: string;
  level: "error" | "warning" | "info";
  message: string;
  person: { id: string; name: string; email: string } | null;
  details: Record<string, string | number | null>;
}

const OLGA = { id: "u-olga", name: "Olga Owner", email: "olga.owner@example.com" };
const LOGS: Log[] = [
  {
    id: 5,
    created_date: "2026-12-19T15:20:00.000Z",
    level: "error",
    message: "The payment provider did not answer",
    person: OLGA,
    details: {
      method: "POST",
      class: "PaymentController",
      action: "charge",
      type: "SERVICE_UNAVAILABLE",
      status: 503,
      ip_address: "203.0.113.7",
    },
  },
  {
    id: 4,
    created_date: "2026-12-19T11:05:00.000Z",
    level: "warning",
    message: "Wrong password",
    person: OLGA,
    details: {
      method: "POST",
      class: "AuthController",
      action: "signIn",
      type: "UNAUTHORIZED",
      status: 401,
    },
  },
  {
    id: 3,
    created_date: "2026-12-18T09:00:00.000Z",
    level: "info",
    message: "The nightly report was sent",
    person: null,
    details: { class: "ReportJob", action: "run" },
  },
  {
    id: 2,
    created_date: "2026-12-17T18:30:00.000Z",
    level: "warning",
    message: "Too many requests from one address",
    person: null,
    details: { type: "TOO_MANY_REQUESTS", status: 429, ip_address: "198.51.100.4" },
  },
  {
    id: 1,
    created_date: "2026-12-16T08:00:00.000Z",
    level: "info",
    message: "The server started",
    person: null,
    details: {},
  },
];

const PARTS = ["ai", "permissions", "subscription_metrics", "udc", "orders"];

const FLAGS = [
  {
    name: "new_dashboard",
    description: "The new home with the numbers of the week.",
    reach: "some",
    roles: [{ code: "admin", name: "Administrator" }],
    people: 2,
    percentage: 20,
    plans: [],
  },
  {
    name: "weekly_reports",
    description: "Reports by week.",
    reach: "plans_only",
    roles: [],
    people: 0,
    percentage: null,
    plans: [{ code: "pro", name: "Pro" }],
  },
  {
    name: "dark_mode",
    description: "",
    reach: "everyone",
    roles: [],
    people: 0,
    percentage: null,
    plans: [],
  },
  {
    name: "beta_import",
    description: "Import from a spreadsheet.",
    reach: "off",
    roles: [],
    people: 0,
    percentage: null,
    plans: [],
  },
];

const envelope = (status: number, data: unknown, info: string, extra = {}): Reply => ({
  status,
  body: {
    status: {
      id: status === 200 ? 1 : status,
      message: status === 200 ? "Success" : "Error",
      http_code: status,
    },
    data,
    info,
    ...extra,
  },
});
const ok = (data: unknown, extra = {}) => envelope(200, data, "Success", extra);
const forbidden = () => envelope(403, null, "Forbidden");

/** A day (`2026-12-19`) or a moment; a day as [end] covers it until its last millisecond. */
const momentOf = (value: string | null, end: boolean): Date | null => {
  if (value === null || value === "") return null;
  if (value.length === 10) return new Date(`${value}T${end ? "23:59:59.999" : "00:00:00.000"}Z`);
  return new Date(value);
};

/** The logs of [query], newest first, as `GET /logs` filters them. */
function searchLogs(query: URLSearchParams): Reply {
  const level = query.get("level") ?? "";
  if (level !== "" && !["error", "warning", "info"].includes(level))
    return envelope(400, { reason: "invalid_level" }, "Invalid Query Params");
  const q = (query.get("q") ?? "").toLowerCase();
  const person = (query.get("person") ?? "").toLowerCase();
  const from = momentOf(query.get("from"), false);
  const to = momentOf(query.get("to"), true);
  const rows = LOGS.filter(
    (log) =>
      (level === "" || log.level === level) &&
      (q === "" || log.message.toLowerCase().includes(q)) &&
      (person === "" || (log.person?.email.toLowerCase().includes(person) ?? false)) &&
      (from === null || new Date(log.created_date) >= from) &&
      (to === null || new Date(log.created_date) <= to),
  );
  const page = Math.max(1, Number(query.get("page") ?? 1));
  const size = Math.max(1, Number(query.get("size") ?? 10));
  return ok(rows.slice((page - 1) * size, page * size), {
    pagination: {
      total: rows.length,
      page,
      size,
      total_pages: Math.max(1, Math.ceil(rows.length / size)),
    },
  });
}

export function createSystemMock(): FeatureMock {
  let on = false;
  let driver: "memory" | "redis" = "memory";
  let cleared: string[] = [];

  const superAdmin = (systemKey: string | null) => systemKey === "super_admin";
  const PERMISSIONS = ["log.get_all", "cache.read", "cache.clear", "module.read"];

  const cacheStats = () =>
    ok({
      driver,
      prefix: "tenshi",
      namespaces: PARTS.map((namespace) => {
        // "udc" was never read; a cleared part counts from zero again
        const quiet = namespace === "udc" || cleared.includes(namespace);
        return {
          namespace,
          driver,
          hits: quiet ? 0 : 30,
          misses: quiet ? 0 : 10,
          sets: 0,
          deletes: 0,
          invalidations: 0,
          loads: 0,
          coalesced: 0,
          errors: 0,
          hit_rate: quiet ? 0 : 0.75,
        };
      }),
    });

  const route = (call: FeatureMockCall, can: (permission: string) => boolean): Reply | null => {
    const { method, path } = call;
    const ours =
      path === "/logs" ||
      path === "/cache/stats" ||
      path.startsWith("/cache/namespaces/") ||
      path === "/features/flags";
    if (!ours || !on) return null;
    if (method === "GET" && path === "/logs")
      return can("log.get_all") ? searchLogs(call.query) : forbidden();
    if (method === "GET" && path === "/cache/stats")
      return can("cache.read") ? cacheStats() : forbidden();
    if (method === "DELETE" && path.startsWith("/cache/namespaces/")) {
      if (!can("cache.clear")) return forbidden();
      const name = decodeURIComponent(path.slice("/cache/namespaces/".length));
      if (!PARTS.includes(name)) return envelope(404, null, "Not Found");
      cleared.push(name);
      return ok({ namespace: name, cleared: true });
    }
    if (method === "GET" && path === "/features/flags")
      return can("module.read") ? ok({ flags: FLAGS }) : forbidden();
    return null;
  };

  return {
    control: "system",
    setup: (body) => {
      if (typeof body.on === "boolean") on = body.on;
      if (body.driver === "memory" || body.driver === "redis") driver = body.driver;
      return { on, driver, cleared };
    },
    reset: () => {
      on = false;
      driver = "memory";
      cleared = [];
    },
    modules: () => (on ? ["logs", "cache", "preferences"] : []),
    permissions: (user) =>
      on && superAdmin(user.role.system_key)
        ? PERMISSIONS.map((key) => ({ key, scope: "all" as const }))
        : [],
    // The permissions come from this mock (`permissions` above), so the role decides, as it does there
    route: (call, context) =>
      route(
        call,
        (permission) =>
          superAdmin(context.user.role.system_key) && PERMISSIONS.includes(permission),
      ),
  };
}
