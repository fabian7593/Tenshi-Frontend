import { describe, expect, it } from "vitest";
import {
  CHURN_REASONS,
  churnReasonKey,
  csvCell,
  currencyLines,
  formatMinor,
  formatRate,
  metricsHref,
  newPayingCustomers,
  parseMetricsQuery,
  toCsv,
  type MetricsView,
} from "./rules";

const NOW = new Date("2026-12-08T15:00:00Z");

const view = (patch: Partial<MetricsView> = {}): MetricsView => ({
  generatedAt: "2026-12-08T15:00:00Z",
  tenancy: "single",
  countedBy: "user",
  range: { from: "2026-11-09T00:00:00Z", to: "2026-12-09T00:00:00Z" },
  mrrPastDue: "include",
  mrr: { USD: 12500, CRC: 450000 },
  arr: { USD: 150000, CRC: 5400000 },
  counts: { active: 12, trialing: 3, pastDue: 2, cancelScheduled: 1, paused: 0 },
  complimentaryActive: 2,
  paidSeats: 24,
  plans: [{ planCode: "pro", planName: "Pro", subscribers: 8, paidSeats: 24, mrr: { USD: 8000 } }],
  newSubscriptions: 5,
  trialsStarted: 10,
  trialsConverted: 4,
  conversionRate: 0.4,
  churned: 3,
  churnedByReason: { too_expensive: 2, unknown: 1 },
  activeAtStart: 20,
  churnRate: 0.15,
  revenue: { USD: 3000 },
  series: [{ month: "2026-12", new: 5, churned: 3, revenue: { USD: 3000, CRC: 90000 } }],
  ...patch,
});

describe("the range of the panel", () => {
  it("is the last 30 days by default, whole days in UTC, grace days counted", () => {
    expect(parseMetricsQuery({}, NOW)).toEqual({
      preset: "30d",
      from: "2026-11-09",
      to: "2026-12-08",
      mrrPastDue: "include",
      invalidCustom: false,
    });
  });

  it("knows the 90 days and the 12 months, and the switch of the MRR", () => {
    expect(parseMetricsQuery({ range: "90d" }, NOW)).toMatchObject({
      preset: "90d",
      from: "2026-09-10",
    });
    const year = parseMetricsQuery({ range: "12m", mrr: "exclude" }, NOW);
    expect(year).toMatchObject({ preset: "12m", from: "2025-12-09", mrrPastDue: "exclude" });
  });

  it("takes a custom range that the backend accepts and refuses the others", () => {
    const custom = (from: string, to: string) =>
      parseMetricsQuery({ range: "custom", from, to }, NOW);
    expect(custom("2026-01-01", "2026-01-31")).toMatchObject({
      preset: "custom",
      from: "2026-01-01",
      to: "2026-01-31",
      invalidCustom: false,
    });
    expect(custom("2026-02-01", "2026-01-31").invalidCustom).toBe(true);
    expect(custom("2025-01-01", "2026-12-31").invalidCustom).toBe(true);
    expect(custom("nope", "2026-01-31")).toMatchObject({ preset: "30d", invalidCustom: true });
    expect(custom("2026-02-30", "2026-03-01").invalidCustom).toBe(true);
    // The longest range, 366 days, still goes
    expect(custom("2025-12-08", "2026-12-08").invalidCustom).toBe(false);
  });

  it("writes the address of a query back", () => {
    expect(metricsHref(parseMetricsQuery({}, NOW))).toBe("/platform/metrics");
    expect(metricsHref(parseMetricsQuery({ range: "90d", mrr: "exclude" }, NOW))).toBe(
      "/platform/metrics?range=90d&mrr=exclude",
    );
    expect(
      metricsHref(
        parseMetricsQuery({ range: "custom", from: "2026-01-01", to: "2026-01-31" }, NOW),
        "/x",
      ),
    ).toBe("/x?range=custom&from=2026-01-01&to=2026-01-31");
  });
});

describe("money and rates", () => {
  it("writes one line per currency, sorted, and never adds them", () => {
    expect(currencyLines({ USD: 100, CRC: 5 })).toEqual([
      { currency: "CRC", minor: 5 },
      { currency: "USD", minor: 100 },
    ]);
    expect(currencyLines({})).toEqual([]);
  });

  it("formats minor units by the digits of the currency", () => {
    expect(formatMinor(12500, "USD", "en")).toBe("$125.00");
    expect(formatMinor(450000, "JPY", "en")).toContain("450,000");
    expect(formatMinor(1, "ZZZ", "en")).toContain("1");
  });

  it("a rate with no base is no data, not 0 %", () => {
    expect(formatRate(null, "en")).toBeNull();
    expect(formatRate(0.4, "en")).toBe("40%");
    expect(formatRate(0, "en")).toBe("0%");
  });

  it("new paying customers are the new subscriptions plus the trials that converted", () => {
    expect(newPayingCustomers(view())).toBe(9);
  });

  it("every reason has a key, and an unknown one is written as no reason", () => {
    expect(CHURN_REASONS).toHaveLength(11);
    expect(churnReasonKey("switching")).toBe("switching");
    expect(churnReasonKey("a_new_one")).toBe("unknown");
  });
});

describe("the CSV", () => {
  it("quotes what needs it and never lets a spreadsheet run a formula", () => {
    expect(csvCell("plain")).toBe("plain");
    expect(csvCell('say "hi", ok')).toBe('"say ""hi"", ok"');
    expect(csvCell("=SUM(A1)")).toBe("'=SUM(A1)");
    expect(csvCell("+1")).toBe("'+1");
    expect(csvCell(-5)).toBe("-5");
    expect(csvCell(null)).toBe("");
  });

  it("has one row per number and one row per currency", () => {
    const lines = toCsv(view()).trimEnd().split("\r\n");
    expect(lines[0]).toBe("section,metric,currency,value");
    expect(lines).toContain("now,complimentary_active,,2");
    expect(lines).toContain("now,paid_seats,,24");
    expect(lines).toContain("plan_paid_seats,pro,,24");
    expect(lines).toContain("now,mrr,CRC,450000");
    expect(lines).toContain("now,mrr,USD,12500");
    expect(lines).toContain("range,new_paying_customers,,9");
    expect(lines).toContain("range,churn_rate,,0.15");
    expect(lines).toContain("churned_by_reason,too_expensive,,2");
    expect(lines).toContain("plan_mrr,pro,USD,8000");
    expect(lines).toContain("month_revenue,2026-12,CRC,90000");
  });

  it("a rate with no base is an empty cell", () => {
    expect(toCsv(view({ churnRate: null, conversionRate: null }))).toContain(
      "range,churn_rate,,\r\n",
    );
  });
});
