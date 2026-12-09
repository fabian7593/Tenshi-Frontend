import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({ tenancy: "single" }))(),
  clearPlanIntent: vi.fn(() => Promise.resolve()),
  forgetPlanIntent: vi.fn(() => Promise.resolve({ ok: true, value: true })),
  quote: vi.fn(),
  changePlan: vi.fn(),
  startTrial: vi.fn(),
  resume: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/lib/session/write", () => ({ clearPlanIntent: mocks.clearPlanIntent }));
vi.mock("@/features/auth/server", () => ({
  forgetPlanIntent: mocks.forgetPlanIntent,
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("../dal/subscription", () => ({
  getChangeQuote: mocks.quote,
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
const quote = (chargeNow: number) => ({
  ok: true,
  value: { chargeNow, kind: "upgrade", applies: "now", inTrial: false },
});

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
    expect(await resumeSubscriptionAction()).toEqual({ ok: true });
    mocks.context = { tenancy: "multi", permissions: ["organization.billing"] };
    expect(await resumeSubscriptionAction()).toEqual({ ok: true });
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
    expect(mocks.changePlan).toHaveBeenCalledWith({ at: "token" }, 3, KEY);
  });

  it("never charges: a change with a charge is refused as payment needed (phase 2b.3)", async () => {
    mocks.quote.mockResolvedValue(quote(3100));
    const result = await changePlanAction(3, KEY);
    expect(result.view).toEqual({ kind: "refused", reason: "payment_needed" });
    expect(mocks.changePlan).not.toHaveBeenCalled();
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
      { planCode: "pro", priceId: 1 },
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
