import { describe, expect, it } from "vitest";
import {
  codeOf,
  creditFields,
  featureGroups,
  followName,
  limitFields,
  type FeatureOption,
  type LimitOption,
  type PlanOptions,
} from "./plan-options";

const feature = (code: string, patch: Partial<FeatureOption> = {}): FeatureOption => ({
  code,
  name: code,
  description: null,
  group: "company",
  declared: true,
  available: true,
  ...patch,
});
const limit = (metric: string, patch: Partial<LimitOption> = {}): LimitOption => ({
  metric,
  period: "lifetime",
  name: metric,
  description: null,
  group: "app",
  declared: true,
  available: true,
  whenEmpty: "unlimited",
  defaultValue: null,
  max: null,
  ...patch,
});
const options: PlanOptions = {
  groups: [
    { key: "company", name: "The company" },
    { key: "app", name: "Of your app" },
  ],
  features: [
    feature("branding"),
    feature("custom_domain", { available: false }),
    feature("ai_agents", { group: "ai" }),
    feature("old_reports", { group: "app", declared: false }),
  ],
  limits: [
    limit("matches_per_week", { period: "week" }),
    limit("uploads.max_file_mb", { whenEmpty: "default", defaultValue: 25 }),
    limit("rag.documents"),
    limit("sessions", { declared: false }),
  ],
  credits: [
    { type: "ai", name: "AI", description: null, group: "ai", declared: true, available: true },
  ],
};

describe("what the editor of a plan offers", () => {
  it("the features by group, without the ones of the AI (they have a section of their own)", () => {
    expect(featureGroups(options, []).map((group) => [group.name, group.items.length])).toEqual([
      ["The company", 1],
      ["Of your app", 1],
    ]);
  });

  it("what the app has off shows only in a plan that has it, so it can be taken out", () => {
    const codes = (chosen: string[]) =>
      featureGroups(options, chosen).flatMap((group) => group.items.map((item) => item.code));
    expect(codes([])).not.toContain("custom_domain");
    expect(codes(["custom_domain"])).toContain("custom_domain");
  });

  it("one just typed by hand appears with the ones of the app, readable", () => {
    const own = featureGroups(options, ["priority_matching"]).find((group) => group.key === "app");
    expect(own?.items.map((item) => item.name)).toEqual(["old_reports", "Priority matching"]);
  });

  it("the limits with a sensible value of their own go apart, and the undeclared ones are not fields", () => {
    const { main, more } = limitFields(options, ["sessions"]);
    expect(main.map((item) => item.metric)).toEqual(["matches_per_week"]);
    expect(more.map((item) => item.metric)).toEqual(["uploads.max_file_mb"]);
  });

  it("the credits of the AI are not repeated, and a kind the plan gives never disappears", () => {
    expect(creditFields(options, ["ai"])).toEqual([]);
    expect(creditFields(options, ["sms"]).map((item) => item.name)).toEqual(["Sms"]);
  });
});

describe("the code of a new plan", () => {
  it("comes out of the name", () => {
    expect(codeOf("Plan Básico 2027")).toBe("plan-basico-2027");
    expect(codeOf("  ¡Más! ")).toBe("mas");
    expect(codeOf("プラン")).toBe("");
    expect(codeOf("a".repeat(60))).toHaveLength(40);
  });

  it("follows the name until somebody writes another one", () => {
    expect(followName("", "", "Pro")).toBe("pro");
    expect(followName("pro", "Pro", "Pro max")).toBe("pro-max");
    expect(followName("mine", "Pro", "Pro max")).toBe("mine");
  });

  it("a name with no letters of the alphabet gets a short one, and keeps it", () => {
    const made = followName("", "", "プラ", () => 0.5);
    expect(made).toMatch(/^plan-[a-z0-9]{4}$/);
    expect(followName(made, "プラ", "プラン", () => 0.1)).toBe(made);
    expect(followName(made, "プラン", "Basic")).toBe("basic");
  });
});
