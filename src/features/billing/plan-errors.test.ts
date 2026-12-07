import { describe, expect, it } from "vitest";
import { planRefusal } from "./plan-errors";

const http = (status: number, body: unknown = null) =>
  ({
    kind: "http",
    status,
    requestId: "r",
    message: null,
    retryAfter: null,
    body,
  }) as const;

describe("planRefusal", () => {
  it("names the reason from the operation, because the backend sends no stable code", () => {
    expect(planRefusal("createPlan", http(409)).reason).toBe("plan_code_taken");
    expect(planRefusal("editPrice", http(409)).reason).toBe("price_in_use");
    expect(planRefusal("archivePlan", http(400)).reason).toBe("default_plan");
  });

  it("does not guess for other operations or statuses", () => {
    expect(planRefusal("editPlan", http(409)).reason).toBeUndefined();
    expect(planRefusal("createPlan", http(400)).reason).toBeUndefined();
    expect(planRefusal("archivePrice", http(409)).reason).toBeUndefined();
  });

  it("never lets the free text of the backend through", () => {
    const body = { status: { http_code: 409 }, data: null, info: "INTERNAL-ONLY uq_plan_code" };
    expect(JSON.stringify(planRefusal("createPlan", http(409, body)))).not.toContain(
      "INTERNAL-ONLY",
    );
  });
});
