import { describe, expect, it } from "vitest";
import { confirmTextOf, dayOf, endOfDay, periodEndIssue, rowActions } from "./admin-rules";
import { cancelReasonKey, isCancelReason } from "./cancel-rules";

const both = (permission: string) =>
  permission === "subscription.update" || permission === "subscription.create";

describe("rowActions", () => {
  it("offers every action of an active subscription to who may update it", () => {
    expect(rowActions({ status: "active", cancelAtPeriodEnd: false }, both)).toEqual({
      changePlan: true,
      extend: true,
      cancelAtEnd: true,
      endNow: true,
    });
  });
  it("does not offer to cancel at the end what already ends", () => {
    expect(rowActions({ status: "active", cancelAtPeriodEnd: true }, both).cancelAtEnd).toBe(false);
  });
  it("offers nothing on a subscription that is over, or without the permission", () => {
    expect(rowActions({ status: "canceled", cancelAtPeriodEnd: false }, both)).toEqual({
      changePlan: false,
      extend: false,
      cancelAtEnd: false,
      endNow: false,
    });
    expect(rowActions({ status: "active", cancelAtPeriodEnd: false }, () => false).endNow).toBe(
      false,
    );
  });
});

describe("the last day", () => {
  it("is the end of a real day, in UTC", () => {
    expect(endOfDay("2027-03-01")).toBe("2027-03-01T23:59:59.000Z");
    expect(endOfDay("2027-02-30")).toBeNull();
    expect(endOfDay("tomorrow")).toBeNull();
    expect(dayOf("2027-03-01T23:59:59.000Z")).toBe("2027-03-01");
  });
  it("must be in the future", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(periodEndIssue("2026-12-08", now)).toBeNull();
    expect(periodEndIssue("2026-12-07", now)).toBe("past");
    expect(periodEndIssue("2026-12-01", now)).toBe("past");
    expect(periodEndIssue("nope", now)).toBe("invalid");
  });
});

describe("confirmTextOf", () => {
  it("is the name of who pays: the company, else the email, else the plan", () => {
    expect(confirmTextOf({ organizationName: "Acme", ownerEmail: "a@b.c", planName: "Pro" })).toBe(
      "Acme",
    );
    expect(confirmTextOf({ organizationName: null, ownerEmail: "a@b.c", planName: "Pro" })).toBe(
      "a@b.c",
    );
    expect(confirmTextOf({ organizationName: null, ownerEmail: null, planName: "Pro" })).toBe(
      "Pro",
    );
  });
});

describe("isCancelReason", () => {
  const offered = ["too_expensive", "missing_features", "not_using", "switching", "other"];
  it("accepts only the reasons the backend offers", () => {
    for (const reason of offered) expect(isCancelReason(reason, offered)).toBe(true);
    expect(isCancelReason("because", offered)).toBe(false);
    expect(isCancelReason("", offered)).toBe(false);
    expect(isCancelReason("too_expensive", [])).toBe(false);
  });

  it("writes a reason the web has no text for as other", () => {
    expect(cancelReasonKey("switching")).toBe("switching");
    expect(cancelReasonKey("moved_abroad")).toBe("other");
  });
});
