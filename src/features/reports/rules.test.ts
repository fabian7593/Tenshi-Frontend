import { describe, expect, it } from "vitest";
import { catalog, query, result } from "../../../test/reports";
import { isByTime, changeOf, niceScale, planOf, timeSeriesOf } from "./chart-rules";
import {
  asCount,
  asList,
  changedQuery,
  chartsOf,
  emptyQuery,
  filtersOf,
  groupsOf,
  measuresOf,
  queryReady,
  valuesOf,
} from "./query-rules";
import { querySchema, widgetSchema } from "./query-schema";
import {
  boardPeriodSearch,
  dashboardsByOrigin,
  draftOfDashboard,
  movedWidget,
  newWidgetId,
  periodReady,
  readBoardPeriod,
  rollingOf,
  rollingPeriod,
  sizeOfAnswer,
  type DashboardRow,
  type Widget,
} from "./rules";

const members = catalog.datasets[0]!;
const widget = (id: string): Widget => ({ id, title: id, size: "small", query: query() });
const row = (id: string, origin: DashboardRow["origin"]): DashboardRow => ({
  id,
  origin,
  title: id,
  description: "",
  charts: 1,
  canEdit: origin === "mine",
  roles: null,
  sharedWithClients: false,
});

describe("a dashboard", () => {
  it("moves a chart one place and stays the same at its ends", () => {
    const widgets = ["a", "b", "c"].map(widget);
    const ids = (list: readonly Widget[]) => list.map((item) => item.id).join("");
    expect(ids(movedWidget(widgets, "b", -1))).toBe("bac");
    expect(ids(movedWidget(widgets, "b", 1))).toBe("acb");
    expect(movedWidget(widgets, "a", -1)).toBe(widgets);
    expect(movedWidget(widgets, "c", 1)).toBe(widgets);
    expect(movedWidget(widgets, "nobody", 1)).toBe(widgets);
  });

  it("gives a new chart an id nobody has, also after deleting one", () => {
    expect(newWidgetId([])).toBe("w1");
    expect(newWidgetId([widget("w1"), widget("w3")])).toBe("w4");
    expect(newWidgetId([widget("w3"), widget("w4")])).toBe("w5");
  });

  it("is listed by who made it, in the order of the page, without empty groups", () => {
    const groups = dashboardsByOrigin([row("team", "app"), row("1", "mine"), row("2", "mine")]);
    expect(groups.map((group) => [group.origin, group.rows.map((item) => item.id)])).toEqual([
      ["mine", ["1", "2"]],
      ["app", ["team"]],
    ]);
  });

  it("keeps who sees it when it is saved again, and one of mine has nobody to share with", () => {
    const board = { ...row("7", "company"), roles: ["support"], widgets: [widget("w1")] };
    expect(draftOfDashboard(board)).toMatchObject({
      scope: "space",
      roles: ["support"],
      sharedWithClients: false,
    });
    expect(draftOfDashboard({ ...board, origin: "mine" })).toMatchObject({
      scope: "person",
      sharedWithClients: null,
    });
  });

  it("takes as much room as its answer needs", () => {
    expect(sizeOfAnswer({ ...result(), chart: "number" })).toBe("small");
    expect(sizeOfAnswer({ ...result(), chart: "table" })).toBe("wide");
  });
});

describe("the period of a dashboard, in the address", () => {
  it("goes to the address and comes back the same", () => {
    for (const chosen of [
      null,
      { period: "last_month", from: null, to: null } as const,
      { period: "last_45_days", from: null, to: null } as const,
      { period: "custom", from: "2026-01-01", to: "2026-02-01" } as const,
      { period: "custom", from: "2026-01-01", to: null } as const,
    ]) {
      const search = new URLSearchParams(boardPeriodSearch(chosen));
      expect(readBoardPeriod(Object.fromEntries(search))).toEqual(chosen);
    }
  });

  it("ignores what is not a period and puts two days in order", () => {
    expect(readBoardPeriod({ period: "forever" })).toBeNull();
    expect(readBoardPeriod({ period: "last_1000_days" })).toBeNull();
    expect(readBoardPeriod({ period: "last_0_weeks" })).toBeNull();
    expect(readBoardPeriod({ period: ["today", "all"] })).toBeNull();
    expect(readBoardPeriod({ period: "custom" })).toBeNull();
    expect(readBoardPeriod({ period: "custom", from: "01/02/2026" })).toBeNull();
    expect(
      readBoardPeriod({ period: "custom", from: "2026-03-01", to: "2026-02-01" }),
    ).toMatchObject({ from: "2026-02-01", to: "2026-03-01" });
  });

  it("the last days, weeks, months or years are the ones the person writes", () => {
    expect(rollingOf("last_45_days")).toEqual({ count: 45, unit: "days" });
    expect(rollingOf("last_month")).toBeNull();
    expect(rollingPeriod(3, "months")).toBe("last_3_months");
    expect(rollingPeriod(5000, "years")).toBe("last_20_years");
    expect(rollingPeriod(0, "weeks")).toBe("last_1_weeks");
    expect(periodReady({ period: "last_3_months", from: null, to: null })).toBe(true);
  });

  it("between two days needs one of them", () => {
    expect(periodReady({ period: "custom", from: null, to: null })).toBe(false);
    expect(periodReady({ period: "custom", from: "2026-03-02", to: "2026-03-01" })).toBe(false);
    expect(periodReady({ period: "custom", from: "2026-03-02", to: null })).toBe(true);
    expect(periodReady({ period: "today", from: null, to: null })).toBe(true);
  });
});

describe("a query written by hand", () => {
  it("offers only what each type of field can do", () => {
    expect(measuresOf(members)).toEqual([
      "count",
      "distinct:person",
      "distinct:role",
      "min:joined",
      "max:joined",
      "distinct:email",
    ]);
    expect(groupsOf(members)).toContain("joined:month");
    expect(groupsOf(members)).not.toContain("joined");
    expect(filtersOf("money")).not.toContain("contains");
    // An amount is added, never a group: each customer would be its own
    expect(groupsOf(catalog.datasets[1]!)).not.toContain("amount");
  });

  it("loses what stopped fitting: the order by a removed field and a shape that cannot be", () => {
    const before = query({
      groups: ["joined:month"],
      order: { by: "joined:month", dir: "asc" },
      chart: "line",
    });
    const after = changedQuery(before, { groups: ["role", "role"] });
    expect(after).toMatchObject({ groups: ["role"], order: null, chart: "auto" });
    expect(changedQuery(before, { filters: [] }).order).not.toBeNull();
  });

  it("goes from counting to a list without the sensitive fields, and back", () => {
    const list = asList(query(), members);
    expect(list).toMatchObject({ measures: [], columns: ["person", "role", "joined"] });
    expect(asCount(list)).toMatchObject({ measures: ["count"], columns: [] });
  });

  it("offers the shapes that fit: a date can be a line, two numbers only a table", () => {
    expect(chartsOf(query())).toEqual(["auto", "table"]);
    expect(chartsOf(query({ groups: ["role"] }))).toEqual(["auto", "bar", "table"]);
    expect(chartsOf(query({ groups: ["joined:month"] }))).toContain("line");
    expect(chartsOf(query({ groups: ["joined:month", "role"] }))).not.toContain("bar");
    expect(chartsOf(query({ measures: [], columns: ["person"] }))).toEqual(["auto"]);
  });

  it("is asked only when it is complete", () => {
    expect(queryReady(emptyQuery("members"))).toBe(true);
    expect(queryReady(query({ measures: [] }))).toBe(false);
    const filter = (value: string | null, op: "is" | "empty" = "is") =>
      query({ filters: [{ field: "role", op, value }] });
    expect(queryReady(filter(""))).toBe(false);
    expect(queryReady(filter("Owner"))).toBe(true);
    expect(queryReady(filter(null, "empty"))).toBe(true);
    expect(queryReady(query({ period: "custom" }))).toBe(false);
    expect(queryReady(query({ period: "custom", from: "2026-02-02", to: "2026-02-01" }))).toBe(
      false,
    );
    expect(valuesOf(["a", 2])).toEqual(["a", "2"]);
    expect(valuesOf(null)).toEqual([]);
  });
});

describe("what the browser may send", () => {
  it("accepts a query of the page and refuses anything that is not one", () => {
    expect(querySchema.safeParse(query()).success).toBe(true);
    expect(querySchema.safeParse({ ...query(), sql: "select 1" }).success).toBe(false);
    expect(querySchema.safeParse(query({ from: "today" })).success).toBe(false);
    expect(querySchema.safeParse({ ...query(), chart: "pie" }).success).toBe(false);
    expect(widgetSchema.safeParse({ ...widget("w1"), id: "../x" }).success).toBe(false);
  });
});

describe("what a chart draws", () => {
  const columns = [
    { key: "joined:month", role: "group", type: "date", grain: "month" },
    { key: "role", role: "group", type: "choice", grain: null },
    { key: "count", role: "measure", type: "number", grain: null },
  ].map((column) => ({ label: null, operation: null, ...column })) as ReturnType<
    typeof result
  >["columns"];

  it("puts one line per group, the biggest first, with a gap where there is nothing", () => {
    const answer = result({
      columns,
      rows: [
        ["2026-01", "Member", 1],
        ["2026-02", "Member", 5],
        ["2026-02", "Owner", 9],
        [null, "Owner", 100],
      ],
    });
    expect(isByTime(answer)).toBe(true);
    const drawn = timeSeriesOf(answer, (values, index) => String(values[index]));
    expect(drawn.dates).toEqual(["2026-01", "2026-02"]);
    expect(drawn.series.map((line) => [line.name, line.values])).toEqual([
      ["Owner", [null, 9]],
      ["Member", [1, 5]],
    ]);
    expect(drawn.left).toBe(0);
  });

  it("draws the five biggest lines and says how many are left", () => {
    const rows = Array.from({ length: 8 }, (_one, index) => [
      "2026-01",
      `r${String(index)}`,
      index,
    ]);
    const drawn = timeSeriesOf(result({ columns, rows }), (values, index) => String(values[index]));
    expect(drawn.series.map((line) => line.name)).toEqual(["r7", "r6", "r5", "r4", "r3"]);
    expect(drawn.left).toBe(3);
  });

  it("keeps the currencies apart", () => {
    const money = result({
      columns: [
        { ...columns[1]!, key: "plan" },
        { ...columns[2]!, role: "currency", type: "currency", key: "currency" },
        { ...columns[2]!, type: "money", key: "sum:amount" },
      ],
      rows: [
        ["Pro", "USD", 1900],
        ["Pro", "CRC", 900000],
      ],
    });
    expect(planOf(money)).toMatchObject({ measure: 2, currency: 1, currencies: ["USD", "CRC"] });
  });

  it("writes round numbers on the axis, from 0, and never halves of a person", () => {
    expect(niceScale(706, true)).toEqual({ top: 800, ticks: [0, 200, 400, 600, 800] });
    expect(niceScale(3, true)).toEqual({ top: 3, ticks: [0, 1, 2, 3] });
    expect(niceScale(0, true)).toEqual({ top: 1, ticks: [0, 1] });
    expect(niceScale(0.8, false).top).toBeGreaterThanOrEqual(0.8);
  });

  it("compares with the period before only when there is something to compare", () => {
    expect(changeOf(12, 10)).toBeCloseTo(0.2);
    expect(changeOf(5, 0)).toBeNull();
    expect(changeOf(5, null)).toBeNull();
  });
});
