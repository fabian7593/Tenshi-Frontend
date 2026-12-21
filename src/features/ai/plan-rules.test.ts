import { describe, expect, it } from "vitest";
import { paysThePlan, sectionWithoutAgents } from "./plan-rules";

describe("the section of the agents when the platform turned them off", () => {
  it("opens on its tasks while they are on, and is not there without them", () => {
    expect(sectionWithoutAgents({ agents: "off", tasks: "on" })).toBe("tasks");
    expect(sectionWithoutAgents({ agents: "off", tasks: "not_in_plan" })).toBe("tasks");
    expect(sectionWithoutAgents({ agents: "off", tasks: "off" })).toBeNull();
  });
});

describe("who may change the plan that leaves out a piece of the AI", () => {
  it("is whoever pays it: the account alone, or who has the billing of the company", () => {
    expect(paysThePlan(true, "single", false)).toBe(true);
    expect(paysThePlan(true, "multi", true)).toBe(true);
    expect(paysThePlan(true, "multi", false)).toBe(false);
    expect(paysThePlan(false, "multi", true)).toBe(false);
  });
});
