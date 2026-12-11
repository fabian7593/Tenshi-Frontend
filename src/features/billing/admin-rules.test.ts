import { describe, expect, it } from "vitest";
import {
  GIFT_LENGTHS,
  confirmTextOf,
  giftSeatsOf,
  isGiftLength,
  lastDayOf,
  periodEndIssue,
  rowActions,
} from "./admin-rules";
import { cancelReasonKey, isCancelReason } from "./cancel-rules";

const both = (permission: string) =>
  permission === "subscription.update" || permission === "subscription.create";

const paid = {
  status: "active" as const,
  cancelAtPeriodEnd: false,
  currentPeriodEnd: "2026-12-31T00:00:00Z",
  complimentary: false,
  endsAt: null,
};

describe("rowActions", () => {
  it("offers everything but another plan on a paid subscription, which only its customer changes", () => {
    expect(rowActions(paid, both)).toEqual({
      changePlan: false,
      extend: true,
      cancelAtEnd: true,
      endNow: true,
    });
  });
  it("does not offer to cancel at the end what already ends", () => {
    expect(rowActions({ ...paid, cancelAtPeriodEnd: true }, both).cancelAtEnd).toBe(false);
  });
  it("offers nothing on a subscription that is over, or without the permission", () => {
    expect(rowActions({ ...paid, status: "canceled" }, both)).toEqual({
      changePlan: false,
      extend: false,
      cancelAtEnd: false,
      endNow: false,
    });
    expect(rowActions(paid, () => false).endNow).toBe(false);
  });
  it("moves the end of a gift that has one, and cancels at the end only a gift with no end", () => {
    const gift = { ...paid, complimentary: true };
    expect(rowActions({ ...gift, endsAt: "2027-06-30T23:59:59Z" }, both)).toEqual({
      changePlan: true,
      extend: true,
      cancelAtEnd: false,
      endNow: true,
    });
    expect(rowActions(gift, both)).toEqual({
      changePlan: true,
      extend: false,
      cancelAtEnd: true,
      endNow: true,
    });
  });
});

describe("a gift", () => {
  it("lasts one of three ways and ends on its own day, not at its free period", () => {
    expect(GIFT_LENGTHS).toEqual(["forever", "until", "period"]);
    expect(isGiftLength("until")).toBe(true);
    expect(isGiftLength("always")).toBe(false);
    expect(lastDayOf(paid)).toBe("2026-12-31T00:00:00Z");
    expect(lastDayOf({ ...paid, complimentary: true, endsAt: "2027-06-30T23:59:59Z" })).toBe(
      "2027-06-30T23:59:59Z",
    );
    expect(lastDayOf({ ...paid, complimentary: true })).toBeNull();
  });
});

describe("the last day", () => {
  it("must be in the future", () => {
    const now = new Date("2026-12-07T12:00:00Z");
    expect(periodEndIssue("2026-12-08", now, "UTC")).toBeNull();
    expect(periodEndIssue("2026-12-07", now, "UTC")).toBe("past");
    expect(periodEndIssue("2026-12-01", now, "UTC")).toBe("past");
    expect(periodEndIssue("nope", now, "UTC")).toBe("invalid");
  });
  it("is judged by the day it is in the zone of the billing dates", () => {
    const now = new Date("2026-12-07T20:00:00Z");
    expect(periodEndIssue("2026-12-08", now, "America/Costa_Rica")).toBeNull();
    expect(periodEndIssue("2026-12-08", now, "Asia/Tokyo")).toBe("past");
  });
});

describe("giftSeatsOf", () => {
  it("reads how many people fit, and nothing is the limit of the plan", () => {
    expect(giftSeatsOf(" 10 ")).toBe(10);
    expect(giftSeatsOf("  ")).toBeNull();
    for (const text of ["0", "2.5", "-3", "ten", "1e3", "100001"])
      expect(giftSeatsOf(text)).toBe("invalid");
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
