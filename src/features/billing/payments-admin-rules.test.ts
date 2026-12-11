import { describe, expect, it } from "vitest";
import {
  ATTEMPT_KEY,
  NOTE_MAX,
  adminActions,
  adminPaymentsQuery,
  noteIssue,
  refundAmountIssue,
  refundAmountOf,
  refundConfirmText,
  refundConfirmed,
  refundIsOpen,
  refundTone,
  refundableOf,
  rejectReasonIssue,
} from "./payments-admin-rules";

const manualPending = { status: "pending", flow: "manual", amount: 5000, amountRefunded: 0 };
const paid = { status: "succeeded", flow: "direct", amount: 5000, amountRefunded: 0 };

describe("refundableOf", () => {
  it("is what was paid, less what was given back", () => {
    expect(refundableOf({ amount: 5000, amountRefunded: 1500 })).toBe(3500);
  });
  it("counts an open refund (pending or unknown) as spent, as the backend does", () => {
    const refunds = [
      { amount: 1000, status: "pending" },
      { amount: 500, status: "unknown" },
      { amount: 700, status: "failed" },
    ];
    expect(refundableOf({ amount: 5000, amountRefunded: 0 }, refunds)).toBe(3500);
  });
  it("never goes below zero", () => {
    expect(
      refundableOf({ amount: 1000, amountRefunded: 1000 }, [{ amount: 5, status: "pending" }]),
    ).toBe(0);
  });
});

describe("refund states", () => {
  it("only pending and unknown are open", () => {
    expect(["pending", "unknown", "succeeded", "failed"].map(refundIsOpen)).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
  it("gives each state its tone", () => {
    expect(refundTone("succeeded")).toBe("success");
    expect(refundTone("failed")).toBe("danger");
    expect(refundTone("pending")).toBe("warning");
    expect(refundTone("unknown")).toBe("warning");
    expect(refundTone("other")).toBe("neutral");
  });
});

describe("adminActions", () => {
  const on = { canUpdate: true, manualOn: true };
  it("offers approve and reject on a transfer that waits", () => {
    expect(adminActions(manualPending, on)).toEqual({ approve: true, reject: true, refund: false });
  });
  it("offers no decision when transfers are off in the app", () => {
    expect(adminActions(manualPending, { ...on, manualOn: false })).toEqual({
      approve: false,
      reject: false,
      refund: false,
    });
  });
  it("offers nothing without the permission to change payments", () => {
    expect(adminActions(manualPending, { ...on, canUpdate: false }).approve).toBe(false);
    expect(adminActions(paid, { ...on, canUpdate: false }).refund).toBe(false);
  });
  it("offers a refund on a paid payment with something left, and not when all is given back or asked", () => {
    expect(adminActions(paid, on).refund).toBe(true);
    expect(
      adminActions({ ...paid, status: "partially_refunded", amountRefunded: 2000 }, on).refund,
    ).toBe(true);
    expect(adminActions({ ...paid, status: "refunded", amountRefunded: 5000 }, on).refund).toBe(
      false,
    );
    expect(
      adminActions({ ...paid, refunds: [{ amount: 5000, status: "pending" }] }, on).refund,
    ).toBe(false);
  });
  it("does not offer a decision on a payment that is not a transfer or was decided", () => {
    expect(adminActions({ ...manualPending, flow: "direct" }, on).approve).toBe(false);
    expect(adminActions({ ...manualPending, status: "succeeded" }, on).reject).toBe(false);
  });
});

describe("the amount of a refund", () => {
  it("asks for an amount, rejects zero and text, and caps it at what is left", () => {
    expect(refundAmountIssue("", 5000, ".", 2)).toBe("required");
    expect(refundAmountIssue("0", 5000, ".", 2)).toBe("invalid");
    expect(refundAmountIssue("abc", 5000, ".", 2)).toBe("invalid");
    expect(refundAmountIssue("50.01", 5000, ".", 2)).toBe("tooMuch");
    expect(refundAmountIssue("50", 5000, ".", 2)).toBeNull();
    expect(refundAmountIssue("12,50", 5000, ",", 2)).toBeNull();
  });
  it("works in currencies without decimals", () => {
    expect(refundAmountIssue("1500", 1500, ".", 0)).toBeNull();
    expect(refundAmountIssue("1501", 1500, ".", 0)).toBe("tooMuch");
  });
  it("is the rest in full mode and the typed amount in partial mode", () => {
    expect(refundAmountOf("full", "", 3500, ".", 2)).toBe(3500);
    expect(refundAmountOf("full", "", 0, ".", 2)).toBeNull();
    expect(refundAmountOf("partial", "10.50", 3500, ".", 2)).toBe(1050);
    expect(refundAmountOf("partial", "99", 3500, ".", 2)).toBeNull();
  });
  it("asks to type the amount back before money moves, in the separator of the language", () => {
    expect(refundConfirmText(1050, ".", 2)).toBe("10.50");
    expect(refundConfirmText(1050, ",", 2)).toBe("10,50");
    expect(refundConfirmed("10.5", 1050, ".", 2)).toBe(true);
    expect(refundConfirmed("10,50", 1050, ",", 2)).toBe(true);
    expect(refundConfirmed("10", 1050, ".", 2)).toBe(false);
    expect(refundConfirmed("", 1050, ".", 2)).toBe(false);
  });
});

describe("the reasons and notes", () => {
  it("requires a short reason to reject", () => {
    expect(rejectReasonIssue("  ")).toBe("required");
    expect(rejectReasonIssue("x".repeat(NOTE_MAX + 1))).toBe("tooLong");
    expect(rejectReasonIssue("The amount does not match")).toBeNull();
  });
  it("only limits the length of an optional note", () => {
    expect(noteIssue("")).toBeNull();
    expect(noteIssue("x".repeat(NOTE_MAX))).toBeNull();
    expect(noteIssue("x".repeat(NOTE_MAX + 1))).toBe("tooLong");
  });
  it("accepts a UUID as the key of an attempt, and nothing odd", () => {
    expect(ATTEMPT_KEY.test("0f3c9a2e-5b1d-4c7e-9a10-6d2b8e4f1a33")).toBe(true);
    expect(ATTEMPT_KEY.test("short")).toBe(false);
    expect(ATTEMPT_KEY.test("has spaces in it please")).toBe(false);
  });
});

describe("the date filters", () => {
  it("rewrites only the date filters of the query and drops a wrong day", () => {
    expect(
      adminPaymentsQuery(
        {
          status: "succeeded",
          page: 2,
          created_date_from: "2026-03-05",
          created_date_to: "2026-03-07",
        },
        "UTC",
      ),
    ).toEqual({
      status: "succeeded",
      page: 2,
      created_date_from: "2026-03-05T00:00:00.000Z",
      created_date_to: "2026-03-07T23:59:59.999Z",
    });
    for (const day of ["nope", "2026-02-30", "05/03/2026", ""])
      expect(adminPaymentsQuery({ created_date_from: day, q: "PAY" }, "UTC")).toEqual({ q: "PAY" });
  });
  it("filters by the days of the zone the list is written in", () => {
    expect(
      adminPaymentsQuery(
        { created_date_from: "2026-03-05", created_date_to: "2026-03-05" },
        "America/Costa_Rica",
      ),
    ).toEqual({
      created_date_from: "2026-03-05T06:00:00.000Z",
      created_date_to: "2026-03-06T05:59:59.999Z",
    });
  });
});
