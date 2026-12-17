import { beforeEach, describe, expect, it, vi } from "vitest";
import { query, result } from "../../../test/reports";

/** The actions and the route of the files: who may, what is checked before the backend, and what comes back. */

const mocks = vi.hoisted(() => {
  const who: { allowed: boolean; session: { at: string } | null } = {
    allowed: true,
    session: { at: "token" },
  };
  const dal = {
    deleteDashboard: vi.fn(),
    draftQuery: vi.fn(),
    exportReport: vi.fn(),
    getDashboard: vi.fn(),
    getDashboards: vi.fn(),
    runQuery: vi.fn(),
    saveDashboard: vi.fn(),
  };
  return Object.assign(who, { dal });
});
vi.mock("server-only", () => ({}));
vi.mock("./access", () => ({ mayUseReports: () => mocks.allowed }));
vi.mock("./dal/reports", () => mocks.dal);
vi.mock("@/lib/session/server", () => ({ readSession: () => Promise.resolve(mocks.session) }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: {} }),
  loadSessionContext: () => Promise.resolve({ ok: true, value: {} }),
}));
vi.mock("@/features/site/server", () => ({
  guardSameSite: (request: Request) =>
    Promise.resolve(
      request.headers.get("sec-fetch-site") === "same-origin"
        ? null
        : new Response(null, { status: 403 }),
    ),
}));

import {
  addChartAction,
  deleteDashboardAction,
  draftQueryAction,
  editableDashboardsAction,
  runQueryAction,
  saveDashboardAction,
} from "./actions/reports";
import { handleReportDownload } from "./download-handler";

const ok = <T>(value: T) => Promise.resolve({ ok: true as const, value });
const refused = (status: number, data: unknown = null) =>
  Promise.resolve({ ok: false as const, error: { kind: "http", status, data } });
const chart = { title: "People", size: "small", query: query() } as const;
const board = {
  id: "7",
  origin: "mine",
  title: "Mine",
  description: "Mondays",
  charts: 1,
  canEdit: true,
  roles: null,
  sharedWithClients: false,
  widgets: [{ id: "w1", ...chart }],
} as const;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.allowed = true;
  mocks.session = { at: "token" };
  mocks.dal.saveDashboard.mockImplementation(() => ok("7"));
});

describe("the actions of the reports", () => {
  it("without the permission nothing reaches the backend", async () => {
    mocks.allowed = false;
    const answers = await Promise.all([
      runQueryAction(query()),
      draftQueryAction("how many?", null),
      saveDashboardAction(null, {}),
      deleteDashboardAction("7"),
      editableDashboardsAction(),
      addChartAction(null, "Mine", chart),
    ]);
    for (const answer of answers) expect(answer).toEqual({ view: { kind: "forbidden" } });
    for (const call of Object.values(mocks.dal)) expect(call).not.toHaveBeenCalled();
  });

  it("what is not a query, a question or a dashboard is refused here", async () => {
    const answers = await Promise.all([
      runQueryAction({ ...query(), sql: "drop" }),
      draftQueryAction("   ", null),
      draftQueryAction("x".repeat(501), null),
      saveDashboardAction("../users", { ...board }),
      deleteDashboardAction("a/b"),
      addChartAction(null, "  ", chart),
      addChartAction("7", null, { ...chart, size: "huge" }),
    ]);
    for (const answer of answers) expect(answer).toEqual({ view: { kind: "refused" } });
    for (const call of Object.values(mocks.dal)) expect(call).not.toHaveBeenCalled();
  });

  it("runs a query and says why when it cannot", async () => {
    mocks.dal.runQuery.mockImplementationOnce(() => ok(result()));
    expect(await runQueryAction(query())).toEqual({ ok: true, value: result() });
    mocks.dal.runQuery.mockImplementationOnce(() => refused(403));
    expect(await runQueryAction(query())).not.toHaveProperty("ok", true);
  });

  it("adds a chart after the ones the dashboard has now, with an id of its own", async () => {
    mocks.dal.getDashboard.mockImplementation(() => ok(board));
    expect(await addChartAction("7", null, chart)).toEqual({ ok: true, value: "7" });
    const [, id, draft] = mocks.dal.saveDashboard.mock.calls[0] as [
      unknown,
      string,
      { description: string; widgets: { id: string }[] },
    ];
    expect(id).toBe("7");
    expect(draft.description).toBe("Mondays");
    expect(draft.widgets.map((item) => item.id)).toEqual(["w1", "w2"]);
  });

  it("a chart of the chat may begin a dashboard, always private", async () => {
    await addChartAction(null, " The month ", chart);
    expect(mocks.dal.saveDashboard).toHaveBeenCalledWith(
      { at: "token" },
      null,
      expect.objectContaining({ scope: "person", title: "The month", roles: null }),
    );
  });

  it("offers only the dashboards this person may change", async () => {
    mocks.dal.getDashboards.mockImplementation(() =>
      ok({
        dashboards: [board, { ...board, id: "team", canEdit: false }],
        limits: { widgets: 20 },
      }),
    );
    const answer = await editableDashboardsAction();
    expect(answer.ok === true && answer.value.dashboards.map((item) => item.id)).toEqual(["7"]);
  });
});

describe("the route of the files", () => {
  const ask = (body: unknown, site = "same-origin") =>
    handleReportDownload(
      new Request("http://localhost:3001/reports/download", {
        method: "POST",
        headers: { "sec-fetch-site": site },
        body: typeof body === "string" ? body : JSON.stringify(body),
      }),
    );
  const body = {
    format: "xlsx",
    title: "Mine",
    items: [{ id: "w1", title: "People", query: query() }],
    period: null,
  };

  it("gives the bytes of the backend as a private file", async () => {
    mocks.dal.exportReport.mockImplementation(() =>
      ok({ bytes: new Uint8Array([80, 75]), contentType: "application/zip", disposition: null }),
    );
    const response = await ask(body);
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toBe("private, no-store");
    expect(response.headers.get("content-disposition")).toContain("report.xlsx");
    expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([80, 75]));
  });

  it("refuses another site, nobody, who may not, and what is not a request of the page", async () => {
    expect((await ask(body, "cross-site")).status).toBe(403);
    expect((await ask("{")).status).toBe(400);
    expect((await ask({ ...body, format: "exe" })).status).toBe(400);
    expect((await ask({ ...body, items: [] })).status).toBe(400);
    expect((await ask(`"${"x".repeat(300 * 1024)}"`)).status).toBe(413);
    mocks.allowed = false;
    expect((await ask(body)).status).toBe(403);
    mocks.session = null;
    expect((await ask(body)).status).toBe(401);
    expect(mocks.dal.exportReport).not.toHaveBeenCalled();
  });

  it("keeps the code of the backend, with words the page can write", async () => {
    mocks.dal.exportReport.mockImplementation(() => refused(503, { reason: "report_too_slow" }));
    const response = await ask(body);
    expect(response.status).toBe(503);
    expect(await response.json()).toHaveProperty("view.kind");
  });
});
