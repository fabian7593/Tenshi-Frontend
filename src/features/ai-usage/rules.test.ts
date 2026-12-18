import { describe, expect, it } from "vitest";
import { usageFigure } from "./figure";
import {
  areaOf,
  byArea,
  everyDay,
  marginOf,
  parseUsageQuery,
  usageHref,
  type UsageRow,
} from "./rules";
import { formatUsd } from "@/lib/i18n/currency";

const NOW = new Date("2026-12-16T15:00:00Z");
const row = (key: string | null, credits: number, tokens = credits * 100): UsageRow => ({
  key,
  label: null,
  requests: 1,
  failed: 0,
  tokens,
  credits,
  costUsd: null,
});

describe("the period of the use", () => {
  it("is this month when the address says nothing", () => {
    expect(parseUsageQuery({}, NOW)).toMatchObject({
      period: "month",
      from: "2026-12-01",
      to: "2026-12-16",
      person: null,
      invalid: false,
    });
  });

  it("knows last month, also across the year, and the last days", () => {
    expect(
      parseUsageQuery({ period: "last_month" }, new Date("2027-01-05T00:00:00Z")),
    ).toMatchObject({ from: "2026-12-01", to: "2026-12-31" });
    expect(parseUsageQuery({ period: "30d" }, NOW)).toMatchObject({
      from: "2026-11-17",
      to: "2026-12-16",
    });
  });

  it("takes two days chosen by the person, and refuses the ones that cannot be read", () => {
    const chosen = { period: "custom", from: "2026-11-03", to: "2026-11-09" };
    expect(parseUsageQuery(chosen, NOW)).toMatchObject({ ...chosen, invalid: false });
    for (const wrong of [
      { from: "2026-11-09", to: "2026-11-03" },
      { from: "2024-01-01", to: "2026-11-03" },
      { from: "2026-02-31", to: "2026-03-03" },
      {},
    ])
      expect(parseUsageQuery({ period: "custom", ...wrong }, NOW)).toMatchObject({
        period: "month",
        from: "2026-12-01",
        invalid: true,
      });
  });

  it("never takes a person that is not an id, and writes only what is not the default", () => {
    expect(parseUsageQuery({ person: "<script>" }, NOW).person).toBeNull();
    const query = parseUsageQuery({ period: "90d", person: "abc-1" }, NOW);
    expect(usageHref("/org/ai/usage", query)).toBe("/org/ai/usage?period=90d&person=abc-1");
    expect(usageHref("/account/ai", parseUsageQuery({}, NOW))).toBe("/account/ai");
  });
});

describe("what the AI was used for", () => {
  it("puts every purpose in the part of the app a person knows", () => {
    expect(areaOf("chat:web")).toBe("chat");
    expect(areaOf("run:quote")).toBe("agents");
    expect(areaOf("embeddings:reindex")).toBe("sources");
    expect(areaOf("product_description")).toBe("other");
    expect(areaOf(null)).toBe("other");
  });

  it("adds the purposes of a part together, the biggest first", () => {
    const areas = byArea([row("chat", 5), row("agent:quote", 20), row("chat:web", 30)], "credits");
    expect(areas.map(({ area, credits }) => [area, credits])).toEqual([
      ["chat", 35],
      ["agents", 20],
    ]);
  });

  it("has every day of the period, also the ones without use", () => {
    const days = everyDay([row("2026-12-02", 7)], "2026-12-01", "2026-12-03");
    expect(days.map(({ day, credits }) => [day, credits])).toEqual([
      ["2026-12-01", 0],
      ["2026-12-02", 7],
      ["2026-12-03", 0],
    ]);
  });

  it("is drawn as a line along the days or as bars, with every measure in its table", () => {
    const figure = {
      title: "Credits",
      group: "Day",
      measures: ["Credits", "Tokens"],
      rows: [{ name: "2026-12-01", values: [5, 500] }],
      range: { from: "2026-12-01", to: "2026-12-01" },
    };
    expect(usageFigure({ ...figure, byDay: true })).toMatchObject({
      chart: "line",
      rows: [["2026-12-01", 5, 500]],
    });
    expect(usageFigure(figure).columns.map((column) => column.role)).toEqual([
      "group",
      "measure",
      "measure",
    ]);
  });
});

describe("the margin of the platform", () => {
  it("counts the credits at the cheapest price and takes the real cost away", () => {
    expect(marginOf({ credits: 1000, costUsd: 4 }, 0.01)).toEqual({ chargedUsd: 10, percent: 60 });
    expect(marginOf({ credits: 100, costUsd: 2 }, 0.01).percent).toBe(-100);
  });

  it("says nothing without a price or with nothing charged", () => {
    expect(marginOf({ credits: 1000, costUsd: 4 }, null)).toEqual({
      chargedUsd: null,
      percent: null,
    });
    expect(marginOf({ credits: 0, costUsd: 4 }, 0.01).percent).toBeNull();
  });

  it("writes a small cost with the decimals it needs", () => {
    expect(formatUsd(0.0042, "en")).toBe("$0.0042");
    expect(formatUsd(31.4, "en")).toBe("$31.40");
  });
});
