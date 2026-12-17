import type { Reply } from "./platform";
import { answerOf, CATALOG, type MockQuery } from "./reports-data";

/**
 * Step 6, the reports and the dashboards in the mock backend (backend 3.1.25): the catalog, the queries over a few rows
 * (reports-data.ts), the question in words, the dashboards and the files. The module is off until `/__reports { on }`, so
 * the other suites see the app without it; `without` takes `report.use` from some emails, `ai: false` the questions in
 * words, and `shares: true` makes the company one that has clients. Test-only.
 */

const envelope = (status: number, message: string, data: unknown) => ({
  status: { id: status === 200 ? 1 : status, message, http_code: status },
  data,
  info: status === 200 ? "Success" : "INTERNAL-ONLY reports",
});
const ok = (data: unknown): Reply => ({ status: 200, body: envelope(200, "Success", data) });
const refuse = (status: number, data: unknown = null): Reply => ({
  status,
  body: envelope(status, "Refused", data),
});

interface MockWidget {
  id: string;
  title: string;
  size: string;
  query: MockQuery;
}
interface Board {
  id: string;
  origin: "mine" | "company" | "app";
  space: string | null;
  owner: string | null;
  title: string;
  description: string;
  widgets: MockWidget[];
  roles: string[] | null;
  shared: boolean;
}

/** Who asks, in the company entered. */
export interface ReportWho {
  email: string;
  organizationId: string | null;
  role: string | null;
  manages: boolean;
}

const ROLES = [
  { code: "manager", name: "Manager" },
  { code: "support", name: "Support" },
  { code: "member", name: "Member" },
];
const LIMITS = { mine: 30, company: 50, widgets: 20 };
/** The bytes of a file of the mock: enough to know that it arrived. */
const TYPES: Record<string, string> = {
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pdf: "application/pdf",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  csv: "text/csv; charset=utf-8",
};

export const queryOf = (part: Partial<MockQuery> & { dataset: string }): MockQuery => ({
  title: "",
  measures: [],
  groups: [],
  columns: [],
  filters: [],
  period: "all",
  from: null,
  to: null,
  order: null,
  limit: null,
  chart: "auto",
  ...part,
});

const OF_THE_APP: Board[] = [
  {
    id: "team",
    origin: "app",
    space: null,
    owner: null,
    title: "The team",
    description: "Who is in the company, with which role and how it grows.",
    roles: null,
    shared: false,
    widgets: [
      {
        id: "people",
        title: "People in the team",
        size: "small",
        query: queryOf({ dataset: "members", measures: ["count"] }),
      },
      {
        id: "roles",
        title: "People by role",
        size: "small",
        query: queryOf({ dataset: "members", measures: ["count"], groups: ["role"] }),
      },
      {
        id: "growth",
        title: "People who joined, by month",
        size: "wide",
        query: queryOf({
          dataset: "members",
          measures: ["count"],
          groups: ["joined:month"],
          period: "last_12_months",
        }),
      },
      {
        id: "last",
        title: "The last ones to join",
        size: "wide",
        query: queryOf({ dataset: "members", columns: ["person", "role", "joined"], limit: 10 }),
      },
      {
        id: "gone",
        title: "A chart that cannot be read",
        size: "small",
        query: queryOf({ dataset: "deleted", measures: ["count"] }),
      },
    ],
  },
];

/** A question in words, as the model of the mock understands it. */
function understood(question: string, current: MockQuery | null): MockQuery | string {
  if (/weather/i.test(question)) return "not_in_data";
  if (/blah/i.test(question)) return "not_understood";
  if (current !== null && /by role/i.test(question))
    return { ...current, title: `${current.title} by role`, groups: [...current.groups, "role"] };
  if (/credit/i.test(question))
    return queryOf({
      dataset: "ai_usage",
      title: "AI credits by day",
      measures: ["sum:credits"],
      groups: ["date:day"],
      period: "last_7_days",
    });
  return queryOf({
    dataset: "members",
    title: "People who joined each month",
    measures: ["count"],
    groups: ["joined:month"],
    period: "this_year",
  });
}

export function createReportsMock() {
  let on = false;
  let ai = true;
  let shares = false;
  let without: string[] = [];
  let slow = false;
  let next = 1;
  let exports: { format: string; title: string; items: number; period: unknown }[] = [];
  const written = new Map<string, Board>();

  const reset = () => {
    on = false;
    ai = true;
    shares = false;
    without = [];
    slow = false;
    next = 1;
    exports = [];
    written.clear();
  };

  const seen = (who: ReportWho): Board[] => {
    const own = [...written.values()].filter(
      (board) =>
        board.space === who.organizationId &&
        (board.origin === "mine"
          ? board.owner === who.email
          : board.roles === null ||
            who.manages ||
            (who.role !== null && board.roles.includes(who.role))),
    );
    return [
      ...own.filter((board) => board.origin === "mine"),
      ...own.filter((board) => board.origin === "company"),
      ...OF_THE_APP,
    ];
  };
  const shown = (board: Board, who: ReportWho) => ({
    id: board.id,
    origin: board.origin,
    title: board.title,
    description: board.description,
    charts: board.widgets.length,
    roles: board.origin === "company" && who.manages ? board.roles : null,
    shared_with_clients: board.origin === "company" && who.manages ? board.shared : null,
    can_edit: board.origin === "mine" || (board.origin === "company" && who.manages),
    updated_by: null,
    updated_date: null,
  });

  const read = (body: Record<string, unknown>, who: ReportWho): Board | Reply => {
    const title = typeof body.title === "string" ? body.title.trim() : "";
    if (title === "") return refuse(400, { errors: [{ field: "title", code: "required" }] });
    const company = body.scope === "space";
    if (company && !who.manages) return refuse(403);
    return {
      id: "",
      origin: company ? "company" : "mine",
      space: who.organizationId,
      owner: company ? null : who.email,
      title,
      description: typeof body.description === "string" ? body.description : "",
      widgets: (Array.isArray(body.widgets) ? body.widgets : []) as MockWidget[],
      roles: Array.isArray(body.roles) ? (body.roles as string[]) : null,
      shared: body.shared_with_clients === true,
    };
  };

  const boards = (
    method: string,
    path: string,
    body: Record<string, unknown>,
    who: ReportWho,
  ): Reply => {
    if (path === "/reports/dashboards" && method === "GET")
      return ok({
        dashboards: seen(who).map((board) => shown(board, who)),
        can_manage: who.manages,
        can_share: who.manages && shares,
        roles: who.manages ? ROLES : [],
        limits: LIMITS,
      });
    if (path === "/reports/dashboards" && method === "POST") {
      const board = read(body, who);
      if ("status" in board) return board;
      board.id = String(next++);
      written.set(board.id, board);
      return ok({ ...shown(board, who), widgets: board.widgets });
    }
    const id = path.slice("/reports/dashboards/".length);
    const found = seen(who).find((board) => board.id === id);
    if (found === undefined) return refuse(404);
    if (method === "GET") return ok({ ...shown(found, who), widgets: found.widgets });
    if (!shown(found, who).can_edit) return refuse(403);
    if (method === "DELETE") {
      written.delete(id);
      return ok({ id, deleted: true });
    }
    const board = read(body, who);
    if ("status" in board) return board;
    written.set(id, { ...board, id });
    return ok({ ...shown({ ...board, id }, who), widgets: board.widgets });
  };

  const route = (
    method: string,
    path: string,
    body: Record<string, unknown>,
    who: ReportWho,
  ): Reply | null => {
    if (!path.startsWith("/reports/")) return null;
    if (!on) return refuse(404);
    if (without.includes(who.email)) return refuse(403);
    if (path === "/reports/catalog")
      return ok({
        datasets: CATALOG,
        ai,
        time_zone: "UTC",
        limits: { rows: 500, export_rows: 5000, widgets: LIMITS.widgets },
      });
    if (path === "/reports/query") {
      if (slow) return refuse(503, { reason: "report_too_slow" });
      const result = answerOf(body as unknown as MockQuery);
      return result === null
        ? refuse(400, { reason: "report_query", errors: [{ field: "dataset", code: "invalid" }] })
        : ok(result);
    }
    if (path === "/reports/results") {
      const period = typeof body.period === "string" ? { period: body.period } : {};
      const items = body.items as { id: string; query: MockQuery }[];
      return ok({
        items: items.map(({ id, query }) => {
          const result = answerOf({ ...query, ...period });
          return { id, result, problem: result === null ? "invalid" : null };
        }),
      });
    }
    if (path === "/reports/draft") {
      if (!ai) return refuse(404);
      const query = understood(
        String(body.question ?? ""),
        (body.current ?? null) as MockQuery | null,
      );
      return typeof query === "string"
        ? ok({ result: null, reason: query })
        : ok({ result: answerOf(query), reason: null });
    }
    if (path === "/reports/export") {
      const format = String(body.format);
      const items = body.items as unknown[];
      const title = String(body.title);
      exports.push({ format, title, items: items.length, period: body.period ?? null });
      return {
        status: 200,
        body: null,
        raw: {
          type: TYPES[format] ?? "application/octet-stream",
          bytes: Buffer.from(`mock ${format} of ${title}`),
          disposition: `attachment; filename="report-2026-12-15.${format}"`,
        },
      };
    }
    if (path === "/reports/dashboards" || path.startsWith("/reports/dashboards/"))
      return boards(method, path, body, who);
    return refuse(404);
  };

  const control = (body: Record<string, unknown>) => {
    if (typeof body.on === "boolean") on = body.on;
    if (typeof body.ai === "boolean") ai = body.ai;
    if (typeof body.shares === "boolean") shares = body.shares;
    if (typeof body.slow === "boolean") slow = body.slow;
    if (Array.isArray(body.without)) without = body.without as string[];
    return { on, exports, boards: [...written.values()] };
  };

  return {
    reset,
    route,
    control,
    isOn: () => on,
    uses: (email: string) => on && !without.includes(email),
  };
}
