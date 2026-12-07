import { describe, expect, it } from "vitest";
import { quoteAction, summaryOf } from "./change-rules";

describe("quoteAction", () => {
  it("confirms with one click a change that charges nothing", () => {
    expect(quoteAction({ chargeNow: 0 })).toBe("confirm");
  });
  it("sends a change that charges to the payment phase", () => {
    expect(quoteAction({ chargeNow: 1 })).toBe("pay");
    expect(quoteAction({ chargeNow: 3100 })).toBe("pay");
  });
});

describe("summaryOf", () => {
  it("says the change is made now and free in the middle of a trial", () => {
    expect(summaryOf({ kind: "downgrade", applies: "now", inTrial: true })).toBe("upgradeTrial");
  });
  it("tells going up from going down, and when the second one waits", () => {
    expect(summaryOf({ kind: "upgrade", applies: "now", inTrial: false })).toBe("upgradeNow");
    expect(summaryOf({ kind: "downgrade", applies: "period_end", inTrial: false })).toBe(
      "downgradeAtEnd",
    );
    expect(summaryOf({ kind: "downgrade", applies: "now", inTrial: false })).toBe("downgradeNow");
  });
});
