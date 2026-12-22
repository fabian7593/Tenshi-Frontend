import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({ permissions: [] }))(),
  approve: vi.fn(),
  reject: vi.fn(),
  refund: vi.fn(),
  resolve: vi.fn(),
  save: vi.fn(),
  archive: vi.fn(),
  remove: vi.fn(),
  revalidate: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next-intl/server", () => ({
  getLocale: () => Promise.resolve("en"),
  getTimeZone: () => Promise.resolve("UTC"),
}));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
  loadBilling: () => Promise.resolve({ currency: "CRC" }),
}));
vi.mock("../dal/payments-admin", () => ({
  approvePayment: mocks.approve,
  rejectPayment: mocks.reject,
  refundPayment: mocks.refund,
  resolveRefund: mocks.resolve,
}));
vi.mock("../dal/coupons-admin", () => ({
  saveCoupon: mocks.save,
  archiveCoupon: mocks.archive,
  deleteCoupon: mocks.remove,
}));
vi.mock("@/lib/session", async (original) => {
  const real = await original<Record<string, unknown>>();
  return {
    ...real,
    can: (context: { permissions?: string[] }, key: string) =>
      context.permissions?.includes(key) === true,
  };
});

import {
  approvePaymentAction,
  refundPaymentAction,
  rejectPaymentAction,
  resolveRefundAction,
} from "./payments-admin";
import { archiveCouponAction, deleteCouponAction, saveCouponAction } from "./coupons-admin";

const KEY = "0f3c9a2e-5b1d-4c7e-9a10-6d2b8e4f1a33";
const http = (status: number) => ({
  ok: false,
  error: { kind: "http", status, info: "DEVELOPER-ONLY-TEXT", data: null },
});
const refunded = { ok: true, value: { refund: { status: "succeeded" } } };
const draft = {
  code: "summer20",
  name: "Summer",
  discountType: "percent",
  percentOff: "20",
  amountOff: "",
  duration: "once",
  periods: "",
  maxRedemptions: "",
  maxPerOwner: "1",
  expiresDay: "",
  plans: [],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { permissions: ["payment.update"] };
});

describe("payments: who may act", () => {
  it("refuses every action without payment.update before asking the backend", async () => {
    mocks.context = { permissions: ["payment.get_all", "payment.get_by_id"] };
    expect(await approvePaymentAction(1, "")).toEqual({ view: { kind: "forbidden" } });
    expect(await rejectPaymentAction(1, "no")).toEqual({ view: { kind: "forbidden" } });
    expect(await refundPaymentAction(1, null, "", KEY)).toEqual({ view: { kind: "forbidden" } });
    expect(await resolveRefundAction(1, 1, "failed", "")).toEqual({ view: { kind: "forbidden" } });
    for (const call of [mocks.approve, mocks.reject, mocks.refund, mocks.resolve])
      expect(call).not.toHaveBeenCalled();
  });
});

describe("payments: approve and reject", () => {
  it("approves with the note trimmed, or without a note, and reads the lists again", async () => {
    mocks.approve.mockResolvedValue({ ok: true, value: true });
    expect(await approvePaymentAction(5, "  checked  ")).toEqual({ ok: true });
    expect(mocks.approve).toHaveBeenCalledWith({ at: "token" }, 5, "checked");
    await approvePaymentAction(5, "   ");
    expect(mocks.approve).toHaveBeenLastCalledWith({ at: "token" }, 5, null);
    // The whole billing of the customer: a refund takes back its balance, and an approval starts its plan
    expect(mocks.revalidate).toHaveBeenCalledWith("/billing", "layout");
  });
  it("requires a reason to reject, and sends it trimmed", async () => {
    expect(await rejectPaymentAction(5, "   ")).toEqual({ view: { kind: "refused" } });
    expect(mocks.reject).not.toHaveBeenCalled();
    mocks.reject.mockResolvedValue({ ok: true, value: true });
    await rejectPaymentAction(5, "  Amount does not match ");
    expect(mocks.reject).toHaveBeenCalledWith({ at: "token" }, 5, "Amount does not match");
  });
  it("refuses a wrong id", async () => {
    expect(await approvePaymentAction(0, "")).toEqual({ view: { kind: "refused" } });
    expect(await rejectPaymentAction(1.5, "x")).toEqual({ view: { kind: "refused" } });
  });
  it("names a payment that somebody decided first, without the text of the backend", async () => {
    mocks.approve.mockResolvedValue(http(409));
    const answer = await approvePaymentAction(5, "");
    expect(answer.view?.reason).toBe("payment_already_decided");
    expect(JSON.stringify(answer)).not.toContain("DEVELOPER-ONLY-TEXT");
  });
});

describe("payments: refunds", () => {
  it("sends the amount, the reason and the key of the attempt, and says what the provider answered", async () => {
    mocks.refund.mockResolvedValue(refunded);
    expect(await refundPaymentAction(5, 1050, " Duplicate charge ", KEY)).toEqual({
      ok: true,
      status: "succeeded",
    });
    expect(mocks.refund).toHaveBeenCalledWith(
      { at: "token" },
      5,
      { amount: 1050, reason: "Duplicate charge" },
      KEY,
    );
  });
  it("sends null for the whole rest", async () => {
    mocks.refund.mockResolvedValue(refunded);
    await refundPaymentAction(5, null, "", KEY);
    expect(mocks.refund).toHaveBeenCalledWith(
      { at: "token" },
      5,
      { amount: null, reason: "" },
      KEY,
    );
  });
  it("refuses a bad amount or a bad key before any money moves", async () => {
    for (const amount of [0, -5, 10.5, Number.NaN])
      expect(await refundPaymentAction(5, amount, "", KEY)).toEqual({ view: { kind: "refused" } });
    expect(await refundPaymentAction(5, 100, "", "short")).toEqual({ view: { kind: "refused" } });
    expect(mocks.refund).not.toHaveBeenCalled();
  });
  it("names too much, a payment that cannot be refunded and a provider that did not answer", async () => {
    mocks.refund.mockResolvedValueOnce(http(400));
    expect((await refundPaymentAction(5, 100, "", KEY)).view?.reason).toBe("refund_too_much");
    mocks.refund.mockResolvedValueOnce(http(409));
    expect((await refundPaymentAction(5, 100, "", KEY)).view?.reason).toBe(
      "payment_not_refundable",
    );
    mocks.refund.mockResolvedValueOnce(http(502));
    expect((await refundPaymentAction(5, 100, "", KEY)).view).toEqual({
      kind: "unavailable",
      reason: "provider_error",
    });
  });
  it("closes an open refund only as succeeded or failed", async () => {
    expect(await resolveRefundAction(5, 2, "pending" as "failed", "")).toEqual({
      view: { kind: "refused" },
    });
    mocks.resolve.mockResolvedValue(refunded);
    expect(await resolveRefundAction(5, 2, "failed", " checked ")).toEqual({
      ok: true,
      status: "succeeded",
    });
    expect(mocks.resolve).toHaveBeenCalledWith({ at: "token" }, 5, 2, {
      status: "failed",
      note: "checked",
    });
  });
});

describe("coupons: who may act", () => {
  it("makes with coupon.create, edits with coupon.update, and each one alone", async () => {
    mocks.context = { permissions: ["coupon.update"] };
    expect(await saveCouponAction(null, draft, [])).toEqual({ view: { kind: "forbidden" } });
    mocks.context = { permissions: ["coupon.create"] };
    expect(await saveCouponAction(3, draft, [])).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("archives with coupon.update and deletes only with coupon.delete", async () => {
    mocks.context = { permissions: ["coupon.update"] };
    expect(await deleteCouponAction(3)).toEqual({ view: { kind: "forbidden" } });
    mocks.context = { permissions: ["coupon.delete"] };
    expect(await archiveCouponAction(3)).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.archive).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });
});

describe("coupons: the work", () => {
  it("checks the draft before the backend and answers with the problems of each field", async () => {
    mocks.context = { permissions: ["coupon.create"] };
    const answer = await saveCouponAction(null, { ...draft, percentOff: "300" }, []);
    expect(answer.view?.issues).toEqual([{ field: "percent_off", code: "out_of_range" }]);
    expect(mocks.save).not.toHaveBeenCalled();
  });
  it("refuses what is not a draft", async () => {
    mocks.context = { permissions: ["coupon.create"] };
    expect(await saveCouponAction(null, { code: 5 }, [])).toEqual({ view: { kind: "refused" } });
  });
  it("sends the code in capitals and answers with the coupon", async () => {
    mocks.context = { permissions: ["coupon.create"] };
    mocks.save.mockResolvedValue({ ok: true, value: { id: 9, code: "SUMMER20" } });
    expect(await saveCouponAction(null, draft, [])).toEqual({
      ok: true,
      coupon: { id: 9, code: "SUMMER20" },
    });
    expect(mocks.save.mock.calls[0]?.[2]).toMatchObject({ code: "SUMMER20", percent_off: 20 });
  });
  it("makes an amount coupon in the one currency of the project, whatever the browser sent", async () => {
    mocks.context = { permissions: ["coupon.create"] };
    mocks.save.mockResolvedValue({ ok: true, value: { id: 9, code: "SUMMER20" } });
    const amount = { ...draft, discountType: "amount", amountOff: "5", currency: "EUR" };
    expect((await saveCouponAction(null, amount, [])).ok).toBe(true);
    expect(mocks.save.mock.calls[0]?.[2]).toMatchObject({ amount_off: 500, currency: "CRC" });
  });
  it("names a code that is taken", async () => {
    mocks.context = { permissions: ["coupon.create"] };
    mocks.save.mockResolvedValue(http(409));
    expect((await saveCouponAction(null, draft, [])).view?.reason).toBe("coupon_code_taken");
  });
  it("names a coupon that was used when it is deleted: it is archived instead", async () => {
    mocks.context = { permissions: ["coupon.delete"] };
    mocks.remove.mockResolvedValue(http(409));
    expect((await deleteCouponAction(3)).view?.reason).toBe("coupon_in_use");
  });
  it("archives and reads the list again", async () => {
    mocks.context = { permissions: ["coupon.update"] };
    mocks.archive.mockResolvedValue({ ok: true, value: { id: 3, code: "OLD" } });
    expect(await archiveCouponAction(3)).toEqual({ ok: true, coupon: { id: 3, code: "OLD" } });
    expect(mocks.revalidate).toHaveBeenCalledWith("/platform/coupons", "layout");
  });
});
