import { describe, expect, it } from "vitest";
import {
  blockedBySupport,
  clockNow,
  COMPANY_ID,
  companyActions,
  daysUntil,
  isCompanyStatus,
  isVisitOver,
  mayLeave,
  visitEndTime,
  visitMinutes,
} from "./console-rules";
import { makeContext } from "../../../test/helpers";
import { readReason } from "./schemas";

const everything = () => true;
const nothing = () => false;
const only =
  (...keys: string[]) =>
  (permission: string) =>
    keys.includes(permission);

describe("companyActions", () => {
  it("offers everything on an active company to who has every permission", () => {
    expect(companyActions({ status: "active", has: everything, supportAccess: "read" })).toEqual({
      rename: true,
      suspend: true,
      reactivate: false,
      close: true,
      support: true,
    });
  });

  it("swaps suspend for reactivate on a suspended company, and still lets support in", () => {
    expect(
      companyActions({ status: "suspended", has: everything, supportAccess: "write" }),
    ).toEqual({ rename: true, suspend: false, reactivate: true, close: true, support: true });
  });

  it("offers nothing on a closed company", () => {
    expect(companyActions({ status: "closed", has: everything, supportAccess: "write" })).toEqual({
      rename: false,
      suspend: false,
      reactivate: false,
      close: false,
      support: false,
    });
  });

  it("follows the permissions one by one", () => {
    const rename = companyActions({
      status: "active",
      has: only("organization.update"),
      supportAccess: "read",
    });
    expect(rename).toMatchObject({ rename: true, suspend: false, close: false, support: false });
    const close = companyActions({
      status: "active",
      has: only("organization.close"),
      supportAccess: "read",
    });
    expect(close).toMatchObject({ rename: false, close: true });
    expect(companyActions({ status: "active", has: nothing, supportAccess: "write" }).support).toBe(
      false,
    );
  });

  it("hides the support button when the project turned support off", () => {
    expect(
      companyActions({ status: "active", has: everything, supportAccess: "off" }).support,
    ).toBe(false);
    expect(
      companyActions({
        status: "active",
        has: only("organization.support_access"),
        supportAccess: "read",
      }).support,
    ).toBe(true);
  });
});

describe("blockedBySupport", () => {
  it("blocks nothing outside a visit", () => {
    expect(blockedBySupport(null, "organization.update")).toBeNull();
    expect(blockedBySupport(null, "organization.close")).toBeNull();
  });

  it("blocks every change in read mode", () => {
    for (const permission of [
      "organization.update",
      "organization.member_manage",
      "organization.invite",
      "organization.role_manage",
      "organization.close",
    ])
      expect(blockedBySupport("read", permission)).toBe("read_only");
  });

  it("lets write mode act except handing the company over and closing it", () => {
    expect(blockedBySupport("write", "organization.update")).toBeNull();
    expect(blockedBySupport("write", "organization.member_manage")).toBeNull();
    expect(blockedBySupport("write", "organization.transfer")).toBe("not_allowed");
    expect(blockedBySupport("write", "organization.close")).toBe("not_allowed");
  });
});

describe("the time of a visit", () => {
  const until = "2026-12-10T15:40:00.000Z";

  it("is over at its end and after, and not before", () => {
    const end = Date.parse(until);
    expect(isVisitOver(until, end - 1)).toBe(false);
    expect(isVisitOver(until, end)).toBe(true);
    expect(isVisitOver(until, end + 60_000)).toBe(true);
  });

  it("writes the end hour in the language and the time zone of the person", () => {
    expect(visitEndTime(until, "en", "UTC")).toBe("03:40 PM");
    expect(visitEndTime(until, "es", "UTC")).toMatch(/^15:40/);
    expect(visitEndTime(until, "en", "America/Costa_Rica")).toBe("09:40 AM");
    expect(visitEndTime(until, "en")).toMatch(/\d{2}:\d{2}/);
  });

  it("counts the minutes of a visit, up to its end or to the time it was meant to end", () => {
    const start = "2026-12-10T14:40:00.000Z";
    expect(visitMinutes(start, null, until)).toBe(60);
    expect(visitMinutes(start, "2026-12-10T14:55:00.000Z", until)).toBe(15);
    // Ended after the planned time: it counts only up to the plan
    expect(visitMinutes(start, "2026-12-10T18:00:00.000Z", until)).toBe(60);
    // Less than a minute counts as one
    expect(visitMinutes(start, "2026-12-10T14:40:10.000Z", until)).toBe(1);
    expect(visitMinutes("nope", null, until)).toBe(0);
  });

  it("reads the clock as a plain number", () => {
    expect(Math.abs(clockNow() - Date.now())).toBeLessThan(1000);
  });
});

describe("readReason", () => {
  it("trims the reason and accepts 3 to 500 characters", () => {
    expect(readReason("  Ticket 4821  ")).toEqual({ ok: true, reason: "Ticket 4821" });
    expect(readReason("abc")).toEqual({ ok: true, reason: "abc" });
    expect(readReason("a".repeat(500)).ok).toBe(true);
  });

  it("answers the code of what is wrong, on the field `reason`", () => {
    const issue = (value: FormDataEntryValue | null) => {
      const result = readReason(value);
      if (result.ok || result.view.kind !== "refused") throw new Error("expected a refusal");
      return result.view.issues?.[0];
    };
    expect(issue(null)).toMatchObject({ field: "reason", code: "required" });
    expect(issue("   ")).toMatchObject({ code: "required" });
    expect(issue("ab")).toMatchObject({ code: "too_short", params: { min: 3 } });
    expect(issue("a".repeat(501))).toMatchObject({ code: "too_long", params: { max: 500 } });
  });
});

describe("daysUntil", () => {
  const now = Date.parse("2026-12-10T12:00:00.000Z");

  it("has no days without a date", () => {
    expect(daysUntil(null, now)).toBeNull();
  });

  it("counts a day started as one, and never goes below zero", () => {
    expect(daysUntil("2026-12-10T12:00:01.000Z", now)).toBe(1);
    expect(daysUntil("2026-12-12T12:00:00.000Z", now)).toBe(2);
    expect(daysUntil("2026-12-01T00:00:00.000Z", now)).toBe(0);
  });
});

describe("what goes into a path", () => {
  it("accepts the plain characters of an id and nothing else", () => {
    expect(COMPANY_ID.test("org-1")).toBe(true);
    expect(COMPANY_ID.test("0e6c1f0a-5b1d-4c0e-8f2a-9b3d4c5e6f70")).toBe(true);
    expect(COMPANY_ID.test("")).toBe(false);
    expect(COMPANY_ID.test("../etc")).toBe(false);
    expect(COMPANY_ID.test("a b")).toBe(false);
    expect(COMPANY_ID.test("a?b=c")).toBe(false);
  });

  it("offers leaving only to a member who is not the owner", () => {
    expect(mayLeave(makeContext())).toBe(true);
    const owner = { code: "o", name: "Owner", level: 70, systemKey: "owner" as const };
    expect(mayLeave(makeContext({ role: owner }))).toBe(false);
    // Caro works in the client through her agency: she is no member of it, so there is nothing to leave
    const agencyAccess = { agencyId: "1", agencyName: "Agency", agencyRole: "member" };
    expect(mayLeave(makeContext({ agencyAccess }))).toBe(false);
    const support = {
      mode: "read",
      until: "2030-01-01T00:00:00Z",
      reason: "A question",
      organizationId: "1",
    } as const;
    expect(mayLeave(makeContext({ support }))).toBe(false);
  });

  it("knows the statuses of a company", () => {
    expect(isCompanyStatus("active")).toBe(true);
    expect(isCompanyStatus("suspended")).toBe(true);
    expect(isCompanyStatus("closed")).toBe(true);
    expect(isCompanyStatus("closing_scheduled")).toBe(false);
  });
});
