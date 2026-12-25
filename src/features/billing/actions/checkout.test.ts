import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({ tenancy: "single" }))(),
  clearPlanIntent: vi.fn(() => Promise.resolve()),
  readPlanIntent: vi.fn(() => Promise.resolve<{ plan: string; price: number } | null>(null)),
  forgetPlanIntent: vi.fn(() => Promise.resolve({ ok: true, value: true })),
  subscribe: vi.fn(),
  renew: vi.fn(),
  payChange: vi.fn(),
  confirm: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/session/write", () => ({
  clearPlanIntent: mocks.clearPlanIntent,
  readPlanIntent: mocks.readPlanIntent,
}));
vi.mock("@/features/auth/server", () => ({
  forgetPlanIntent: mocks.forgetPlanIntent,
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("../dal/payments", () => ({
  subscribe: mocks.subscribe,
  renew: mocks.renew,
  payChange: mocks.payChange,
  confirmPayment: mocks.confirm,
  getPayment: vi.fn(),
  findPaymentByReference: vi.fn(),
}));
vi.mock("@/lib/session/context", async (original) => {
  const real = await original<Record<string, unknown>>();
  return {
    ...real,
    can: (context: { permissions?: string[] }, key: string) =>
      context.permissions?.includes(key) === true,
  };
});

import { checkoutAction, confirmReturnAction, type CheckoutInput } from "./checkout";

const KEY = "attempt-0001";
const input = (extra: Partial<CheckoutInput> = {}): CheckoutInput => ({
  kind: "buy",
  planCode: "agency",
  priceId: 3,
  provider: "stripe",
  flow: "redirect",
  token: null,
  coupon: null,
  key: KEY,
  ...extra,
});
const payment = (status: string, extra: Record<string, unknown> = {}) => ({
  id: 1,
  reference: "PAY-ABCD1234",
  status,
  amount: 4900,
  currency: "USD",
  provider: "stripe",
  purpose: "subscription",
  failureReason: null,
  succeededAt: null,
  ...extra,
});
const answer = (
  status: string,
  nextAction: { type: string; url: string | null } = { type: "none", url: null },
) => ({
  ok: true,
  value: { payment: payment(status), nextAction, subscription: null },
});
const http = (status: number, reason?: string) => ({
  ok: false,
  error: {
    kind: "http",
    status,
    requestId: "r",
    message: null,
    retryAfter: null,
    body: reason === undefined ? null : { status: { http_code: status }, data: { reason } },
  },
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { tenancy: "single" };
});

describe("checkoutAction", () => {
  it("does not write a cookie when there is none to clear (a change would be redirected away from its success screen)", async () => {
    mocks.payChange.mockResolvedValue(answer("succeeded"));
    const state = await checkoutAction(
      input({
        kind: "change",
        planCode: null,
        provider: "fake",
        flow: "direct",
        token: "fake_tok_success",
      }),
    );
    expect(state.outcome?.kind).toBe("done");
    expect(mocks.clearPlanIntent).not.toHaveBeenCalled();
  });

  it("is a success only when the backend says succeeded, and then forgets the plan chosen", async () => {
    mocks.readPlanIntent.mockResolvedValue({ plan: "agency", price: 3 });
    mocks.subscribe.mockResolvedValue(answer("succeeded"));
    const state = await checkoutAction(
      input({ provider: "fake", flow: "direct", token: "fake_tok_success" }),
    );
    expect(state.outcome?.kind).toBe("done");
    expect(mocks.forgetPlanIntent).toHaveBeenCalledTimes(1);
    expect(mocks.clearPlanIntent).toHaveBeenCalledTimes(1);
    // The key of the attempt travels to the backend
    expect(mocks.subscribe).toHaveBeenCalledWith(
      { at: "token" },
      expect.objectContaining({ planCode: "agency", priceId: 3, trial: false }),
      KEY,
    );
  });

  it("follows a redirect to the page of the provider and keeps the plan chosen until it is paid", async () => {
    mocks.subscribe.mockResolvedValue(
      answer("pending", { type: "redirect", url: "https://pay.example.com/x" }),
    );
    const state = await checkoutAction(input());
    expect(state.outcome).toMatchObject({ kind: "redirect", url: "https://pay.example.com/x" });
    expect(mocks.forgetPlanIntent).not.toHaveBeenCalled();
  });

  it("shows what failed and what is unknown", async () => {
    mocks.subscribe.mockResolvedValueOnce(answer("failed"));
    expect((await checkoutAction(input())).outcome?.kind).toBe("failed");
    mocks.subscribe.mockResolvedValueOnce(answer("unknown"));
    expect((await checkoutAction(input())).outcome?.kind).toBe("unknown");
  });

  it("reads the 409 payment_being_verified as unknown, and trial_not_available as a used trial", async () => {
    mocks.subscribe.mockResolvedValueOnce(http(409, "payment_being_verified"));
    expect(await checkoutAction(input())).toEqual({ blocked: true });
    // The 409 of an already canceled payment or a step that cannot be made has NO reason: an ordinary error
    mocks.subscribe.mockResolvedValueOnce(http(409));
    const plain = await checkoutAction(input());
    expect(plain.blocked).toBeUndefined();
    expect(plain.view).toBeDefined();
    // Bought for life in another tab: the reason has its own sentence
    mocks.subscribe.mockResolvedValueOnce(http(409, "lifetime_plan"));
    expect((await checkoutAction(input())).view?.reason).toBe("lifetime_plan");
    mocks.subscribe.mockResolvedValueOnce(http(409, "trial_not_available"));
    expect(await checkoutAction(input({ kind: "trial" }))).toEqual({ trialUnavailable: true });
    expect(mocks.subscribe).toHaveBeenLastCalledWith(
      { at: "token" },
      expect.objectContaining({ trial: true }),
      KEY,
    );
  });

  it("says the answer was lost (so the same key can be sent again) only when none came back", async () => {
    mocks.subscribe.mockResolvedValueOnce({
      ok: false,
      error: { kind: "timeout", requestId: "r", timeoutMs: 3000 },
    });
    expect((await checkoutAction(input())).lost).toBe(true);
    mocks.subscribe.mockResolvedValueOnce(http(503));
    expect((await checkoutAction(input())).lost).toBe(true);
    mocks.subscribe.mockResolvedValueOnce(http(502, "provider_unavailable"));
    expect((await checkoutAction(input())).lost).toBe(true);
    mocks.subscribe.mockResolvedValueOnce(http(400, "invalid_plan"));
    expect((await checkoutAction(input())).lost).toBeUndefined();
  });

  it("says that nothing was charged when the provider refused it or has no keys yet", async () => {
    mocks.subscribe.mockResolvedValueOnce(http(502, "provider_refused"));
    expect(await checkoutAction(input())).toEqual({
      view: { kind: "refused", reason: "provider_refused" },
    });
    mocks.subscribe.mockResolvedValueOnce(http(503, "provider_not_configured"));
    expect(await checkoutAction(input())).toEqual({
      view: { kind: "refused", reason: "provider_not_configured" },
    });
  });

  it("refuses before asking the backend: no right to pay, a token for a real provider, a bad key", async () => {
    mocks.context = { tenancy: "multi", permissions: [] };
    expect(await checkoutAction(input())).toEqual({ view: { kind: "forbidden" } });
    mocks.context = { tenancy: "single" };
    const bad: Partial<CheckoutInput>[] = [
      { flow: "direct", token: "fake_tok_success" },
      { provider: "fake", flow: "direct", token: "card-4242" },
      { key: "short" },
      { kind: "buy", priceId: null },
      { planCode: "Not A Code" },
      { flow: "weird" },
      { coupon: "bad code!" },
    ];
    for (const extra of bad)
      expect(await checkoutAction(input(extra))).toEqual({ view: { kind: "refused" } });
    expect(mocks.subscribe).not.toHaveBeenCalled();
  });

  it("pays a renewal and a change with their own calls", async () => {
    mocks.renew.mockResolvedValue(answer("succeeded"));
    await checkoutAction(input({ kind: "renew", planCode: null, priceId: null }));
    expect(mocks.renew).toHaveBeenCalledTimes(1);
    mocks.payChange.mockResolvedValue(answer("succeeded"));
    await checkoutAction(input({ kind: "change", planCode: null, priceId: 3 }));
    expect(mocks.payChange).toHaveBeenCalledWith(
      { at: "token" },
      expect.objectContaining({ priceId: 3 }),
      KEY,
    );
  });
});

describe("a payment with nothing to pay today", () => {
  const free = { provider: null, flow: null } as const;
  const none = {
    ok: true,
    value: {
      payment: null,
      nextAction: { type: "none", url: null },
      subscription: { trialEndsAt: null, currentPeriodEnd: "2027-01-01T00:00:00Z" },
    },
  };

  it("sends no way of paying for a plan, a trial or a next period that cost nothing", async () => {
    mocks.subscribe.mockResolvedValue(none);
    mocks.renew.mockResolvedValue(none);
    expect((await checkoutAction(input(free))).outcome).toEqual({ kind: "done", payment: null });
    expect(mocks.subscribe).toHaveBeenLastCalledWith(
      { at: "token" },
      expect.objectContaining({ method: null, trial: false }),
      KEY,
    );
    await checkoutAction(input({ ...free, kind: "trial" }));
    expect(mocks.subscribe).toHaveBeenLastCalledWith(
      { at: "token" },
      expect.objectContaining({ method: null, trial: true }),
      KEY,
    );
    await checkoutAction(input({ ...free, kind: "renew", planCode: null, priceId: null }));
    expect(mocks.renew).toHaveBeenLastCalledWith({ at: "token" }, null, KEY);
  });

  it("never sends without a way of paying what always charges", async () => {
    for (const kind of ["change", "seats", "pack"] as const)
      expect(
        await checkoutAction(input({ ...free, kind, planCode: null, priceId: 3, seats: 6 })),
      ).toEqual({ view: { kind: "refused" } });
    // Half a way of paying is a broken form, not a free one
    expect(await checkoutAction(input({ provider: null }))).toEqual({ view: { kind: "refused" } });
  });

  it("says nothing was charged when the backend has something to charge after all", async () => {
    mocks.subscribe.mockResolvedValue(http(400));
    expect(await checkoutAction(input(free))).toEqual({ nothingCharged: true });
    // With a way of paying, a 400 is an ordinary refusal
    expect(await checkoutAction(input())).toHaveProperty("view");
  });

  it("sends the coupon of a purchase, and of nothing else", async () => {
    mocks.subscribe.mockResolvedValue(none);
    await checkoutAction(input({ coupon: "save20" }));
    expect(mocks.subscribe).toHaveBeenLastCalledWith(
      { at: "token" },
      expect.objectContaining({ couponCode: "SAVE20" }),
      KEY,
    );
    await checkoutAction(input({ kind: "trial", coupon: "SAVE20" }));
    expect(mocks.subscribe).toHaveBeenLastCalledWith(
      { at: "token" },
      expect.objectContaining({ couponCode: null }),
      KEY,
    );
  });
});

describe("confirmReturnAction", () => {
  it("sends only the keys of the way back, and always asks the backend to read the provider", async () => {
    mocks.confirm.mockResolvedValue({ ok: true, value: payment("pending") });
    await confirmReturnAction(1, { token: "t", code: "1", evil: "x" });
    expect(mocks.confirm).toHaveBeenCalledWith({ at: "token" }, 1, { token: "t", code: "1" });
    mocks.confirm.mockClear();
    // No key of the way back (a Stripe return): the call is made all the same, with nothing to send
    expect((await confirmReturnAction(1, { payment: "PAY-ABCD1234" })).payment?.status).toBe(
      "pending",
    );
    expect(mocks.confirm).toHaveBeenCalledWith({ at: "token" }, 1, {});
  });
});

describe("an answer with a subscription and no payment", () => {
  it("is done (a change that charges nothing), never a failure", async () => {
    mocks.payChange.mockResolvedValue({
      ok: true,
      value: {
        payment: null,
        nextAction: { type: "none", url: null },
        subscription: { trialEndsAt: null, currentPeriodEnd: "2027-01-01T00:00:00Z" },
      },
    });
    const state = await checkoutAction(input({ kind: "change", planCode: null, priceId: 3 }));
    expect(state.outcome).toEqual({ kind: "done", payment: null });
    expect(state.until).toBe("2027-01-01T00:00:00Z");
  });
});
