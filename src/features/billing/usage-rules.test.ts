import { describe, expect, it } from "vitest";
import { levelOf, percentOf, reachedOf, worstLevel, type UsageMetric } from "./usage-rules";

const metric = (used: number, limit: number | null, name = "matches_per_week"): UsageMetric => ({
  metric: name,
  period: "week",
  limit,
  used,
  remaining: limit === null ? null : Math.max(0, limit - used),
  resetsAt: null,
});

describe("percentOf and levelOf", () => {
  it("is calm below 80 %, warns at 80 % and is in danger at 100 %", () => {
    expect(levelOf(metric(79, 100))).toBe("ok");
    expect(levelOf(metric(80, 100))).toBe("warning");
    expect(levelOf(metric(99, 100))).toBe("warning");
    expect(levelOf(metric(100, 100))).toBe("danger");
    expect(levelOf(metric(130, 100))).toBe("danger");
  });
  it("never goes past 100 and never below 0", () => {
    expect(percentOf(metric(500, 100))).toBe(100);
    expect(percentOf(metric(-5, 100))).toBe(0);
  });
  it("has no bar to fill without a limit", () => {
    expect(percentOf(metric(40, null))).toBeNull();
    expect(levelOf(metric(40, null))).toBe("unlimited");
  });
  it("takes a limit of 0 as reached: the plan does not include it", () => {
    expect(levelOf(metric(0, 0))).toBe("danger");
  });
});

describe("worstLevel and reachedOf", () => {
  it("is the worst level of the list", () => {
    expect(worstLevel([])).toBe("unlimited");
    expect(worstLevel([metric(1, 100), metric(85, 100)])).toBe("warning");
    expect(worstLevel([metric(1, 100), metric(100, 100), metric(85, 100)])).toBe("danger");
  });
  it("names the metrics at their limit", () => {
    const full = metric(10, 10, "saved_searches");
    expect(reachedOf([metric(1, 100), full]).map((item) => item.metric)).toEqual([
      "saved_searches",
    ]);
  });
});
