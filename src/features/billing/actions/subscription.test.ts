import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({ tenancy: "single" }))(),
  clearPlanIntent: vi.fn(() => Promise.resolve()),
  forgetPlanIntent: vi.fn(() => Promise.resolve({ ok: true, value: true })),
  quote: vi.fn(),
  changePlan: vi.fn(),
  startTrial: vi.fn(),
  resume: vi.fn(),
  mine: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/session/write", () => ({ clearPlanIntent: mocks.clearPlanIntent }));
vi.mock("@/features/auth/server", () => ({
  forgetPlanIntent: mocks.forgetPlanIntent,
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("../dal/subscription", () => ({
  getChangeQuote: mocks.quote,
  getMySubscription: mocks.mine,
  changePlan: mocks.changePlan,
  startTrial: mocks.startTrial,
  resumeSubscription: mocks.resume,
  undoChange: vi.fn(),
  cancelSubscription: vi.fn(),
}));
vi.mock("@/lib/session/context", async (original) => {
  const real = await original<Record<string, unknown>>();
  return {
    ...real,
    can: (context: { permissions?: string[] }, key: string) =>
      context.permissions?.includes(key) === true,
  };
});

import {
  changePlanAction,
  consumePlanIntentAction,
  resumeSubscriptionAction,
  startTrialAction,
} from "./subscription";

const KEY = "attempt-0001";
const quote = (chargeNow: number, over: unknown[] = []) => ({
  ok: true,
  value: { chargeNow, kind: "upgrade", applies: "now", inTrial: false, over },
});
const chargedBy = (who: string) => ({
  ok: true,
  value: { subscription: { nextCharge: { chargedBy: who } } },
});
const people = { metric: "members", limit: 2, used: 4, members: 4, invitations: 0 };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { tenancy: "single" };
});

describe("the plan cookie", () => {
  it("is deleted in the browser once the plans screen used it, but the server keeps the plan for other devices", async () => {
    await consumePlanIntentAction();
    expect(mocks.forgetPlanIntent).not.toHaveBeenCalled();
    expect(mocks.clearPlanIntent).toHaveBeenCalledTimes(1);
  });
});

describe("who may act", () => {
  it("lets the person of a single-company app, and a company member with organization.billing", async () => {
    mocks.resume.mockResolvedValue({ ok: true, value: true });
    mocks.mine.mockResolvedValue(chargedBy("provider"));
    expect((await resumeSubscriptionAction()).ok).toBe(true);
    mocks.context = { tenancy: "multi", permissions: ["organization.billing"] };
    expect((await resumeSubscriptionAction()).ok).toBe(true);
  });

  it("says after resuming who pays the next period: its provider may have ended it already", async () => {
    mocks.resume.mockResolvedValue({ ok: true, value: true });
    mocks.mine.mockResolvedValue(chargedBy("provider"));
    expect(await resumeSubscriptionAction()).toEqual({ ok: true, byHand: false });
    mocks.mine.mockResolvedValue(chargedBy("customer"));
    expect(await resumeSubscriptionAction()).toEqual({ ok: true, byHand: true });
  });

  it("says that nothing changed when the provider did not answer to the resume", async () => {
    mocks.resume.mockResolvedValue({ ok: false, error: { kind: "http", status: 502 } });
    expect(await resumeSubscriptionAction()).toEqual({
      view: { kind: "unavailable", reason: "provider_error" },
    });
  });

  it("refuses a company member without the permission before asking the backend", async () => {
    mocks.context = { tenancy: "multi", permissions: [] };
    expect(await resumeSubscriptionAction()).toEqual({ view: { kind: "forbidden" } });
    expect(await startTrialAction("pro", 1, KEY)).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.resume).not.toHaveBeenCalled();
    expect(mocks.startTrial).not.toHaveBeenCalled();
  });
});

describe("changePlanAction", () => {
  it("makes a change that charges nothing", async () => {
    mocks.quote.mockResolvedValue(quote(0));
    mocks.changePlan.mockResolvedValue({
      ok: true,
      value: { status: "scheduled", effectiveAt: "2026-12-27T00:00:00Z" },
    });
    expect(await changePlanAction(3, KEY)).toEqual({
      ok: true,
      scheduled: true,
      effectiveAt: "2026-12-27T00:00:00Z",
    });
    expect(mocks.changePlan).toHaveBeenCalledWith(
      { at: "token" },
      { priceId: 3, seats: null },
      KEY,
    );
  });

  it("sends the seats of a price per person, and refuses a number that cannot be bought", async () => {
    mocks.quote.mockResolvedValue(quote(0));
    mocks.changePlan.mockResolvedValue({
      ok: true,
      value: { status: "scheduled", effectiveAt: "2026-12-27T00:00:00Z" },
    });
    await changePlanAction(3, KEY, 5);
    expect(mocks.changePlan).toHaveBeenCalledWith({ at: "token" }, { priceId: 3, seats: 5 }, KEY);
    expect((await changePlanAction(3, KEY, 0)).view).toEqual({ kind: "refused" });
    expect(mocks.changePlan).toHaveBeenCalledTimes(1);
  });

  it("never charges: a change with a charge is refused as payment needed (phase 2b.3)", async () => {
    mocks.quote.mockResolvedValue(quote(3100));
    const result = await changePlanAction(3, KEY);
    expect(result.view).toEqual({ kind: "refused", reason: "payment_needed" });
    expect(mocks.changePlan).not.toHaveBeenCalled();
  });

  it("never moves to a plan that does not fit: it says what is over (2.1p)", async () => {
    mocks.quote.mockResolvedValue(quote(0, [people]));
    expect(await changePlanAction(3, KEY)).toEqual({
      view: { kind: "refused", reason: "plan_over_limit" },
      over: [people],
    });
    expect(mocks.changePlan).not.toHaveBeenCalled();
    // Something grew between the quote and the change: the backend's 409 brings the list too
    mocks.quote.mockResolvedValue(quote(0));
    mocks.changePlan.mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 409,
        body: { success: false, data: { reason: "plan_over_limit", over: [people] } },
      },
    });
    const raced = await changePlanAction(3, KEY);
    expect(raced.view).toEqual({ kind: "refused", reason: "plan_over_limit" });
    expect(raced.over).toEqual([people]);
  });

  it("checks what the browser sent", async () => {
    expect((await changePlanAction(0, KEY)).view).toEqual({ kind: "refused" });
    expect((await changePlanAction(3, "short")).view).toEqual({ kind: "refused" });
    expect(mocks.quote).not.toHaveBeenCalled();
  });
});

describe("startTrialAction", () => {
  it("returns the day the trial ends", async () => {
    mocks.startTrial.mockResolvedValue({
      ok: true,
      value: { trialEndsAt: "2026-12-21T00:00:00Z", currentPeriodEnd: "2026-12-21T00:00:00Z" },
    });
    expect(await startTrialAction("pro", 1, KEY)).toEqual({
      ok: true,
      endsAt: "2026-12-21T00:00:00Z",
    });
    expect(mocks.startTrial).toHaveBeenCalledWith(
      { at: "token" },
      { planCode: "pro", priceId: 1, seats: null },
      KEY,
    );
    // The plan chosen before is used up: the server forgets it and so does the browser
    expect(mocks.forgetPlanIntent).toHaveBeenCalledTimes(1);
    expect(mocks.clearPlanIntent).toHaveBeenCalledTimes(1);
  });

  it("needs a payment when the backend started nothing (the card at the start)", async () => {
    mocks.startTrial.mockResolvedValue({ ok: true, value: null });
    expect((await startTrialAction("pro", 1, KEY)).view).toEqual({
      kind: "refused",
      reason: "payment_needed",
    });
  });

  it("refuses a plan code or a key that is not well formed", async () => {
    expect((await startTrialAction("Pro Plan", 1, KEY)).view).toEqual({ kind: "refused" });
    expect((await startTrialAction("pro", 1, "a b")).view).toEqual({ kind: "refused" });
    expect(mocks.startTrial).not.toHaveBeenCalled();
  });
});
