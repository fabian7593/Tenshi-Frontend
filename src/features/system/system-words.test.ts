import { describe, expect, it } from "vitest";
import { cachePartKey, hitPercent } from "./cache-words";
import { flagReach, knownFlag, readableFlagName, type FeatureFlag } from "./flag-words";

const flag = (change: Partial<FeatureFlag>): FeatureFlag => ({
  name: "new_dashboard",
  label: null,
  description: "",
  reach: "some",
  roles: [],
  people: 0,
  percentage: null,
  plans: [],
  ...change,
});

describe("feature flags in words", () => {
  it("says off and everyone as they are", () => {
    expect(flagReach(flag({ reach: "off", roles: ["Admin"] }))).toEqual({ kind: "off" });
    expect(flagReach(flag({ reach: "everyone" }))).toEqual({ kind: "everyone" });
  });

  it("joins roles, people, a share and plans", () => {
    expect(
      flagReach(flag({ roles: ["Admin"], people: 2, percentage: 20, plans: ["Pro"] })),
    ).toEqual({
      kind: "some",
      parts: [
        { kind: "roles", names: ["Admin"] },
        { kind: "people", count: 2 },
        { kind: "percentage", value: 20 },
        { kind: "plans", names: ["Pro"] },
      ],
    });
    expect(flagReach(flag({ reach: "plans_only", plans: ["Pro"] }))).toEqual({
      kind: "some",
      parts: [{ kind: "plans", names: ["Pro"] }],
    });
  });

  it("a share of 0 % with nothing else reaches nobody", () => {
    expect(flagReach(flag({ percentage: 0 }))).toEqual({ kind: "off" });
  });

  it("reads the name of a flag as words", () => {
    expect(readableFlagName("new_dashboard")).toBe("New dashboard");
    expect(knownFlag("customer_chat")).toBe("customer_chat");
    expect(knownFlag("new_dashboard")).toBeNull();
    expect(readableFlagName("betaReports")).toBe("Beta reports");
    expect(readableFlagName("ai.search-v2")).toBe("Ai search v2");
  });
});

describe("the cache in words", () => {
  it("names the known parts and keeps the others apart", () => {
    expect(cachePartKey("udc")).toBe("udc");
    expect(cachePartKey("plans")).toBe("plans");
    expect(cachePartKey("credit_action_prices")).toBe("credit_action_prices");
    expect(cachePartKey("orders")).toBe("other");
  });

  it("gives the share of reads found ready", () => {
    expect(hitPercent(0, 0)).toBe(0);
    expect(hitPercent(3, 1)).toBe(75);
  });
});

describe("the filter of the automatic tasks fits its box", () => {
  // The box of a filter of the log is about 30 letters wide: a longer choice was cut on every computer width
  it("says its choices in at most 30 letters in every language", async () => {
    for (const language of ["en", "es", "pt-BR", "ja", "zh-CN"]) {
      const { system } = (await import(`./messages/${language}.json`)) as {
        system: { logs: { routine: Record<string, string> } };
      };
      for (const text of Object.values(system.logs.routine))
        expect(text.length).toBeLessThanOrEqual(30);
    }
  });
});
