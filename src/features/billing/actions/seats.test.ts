import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({}))(),
  quote: vi.fn(),
  change: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("../dal/seat-offer", () => ({ loadSeatOffer: () => Promise.resolve(null) }));
vi.mock("../dal/subscription", () => ({ getSeatsQuote: mocks.quote, changeSeats: mocks.change }));

import { changeSeatsAction, quoteSeatsAction } from "./seats";

const KEY = "attempt-0001";
const over = [{ metric: "members", used: 5, limit: 4, members: 5, invitations: 0 }];
const quote = (chargeNow: number, list: unknown[] = []) => ({
  ok: true,
  value: { chargeNow, over: list },
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { tenancy: "multi", permissions: new Set(["organization.billing"]) };
  mocks.change.mockResolvedValue({
    ok: true,
    value: { status: "scheduled", effectiveAt: "2026-12-24T00:00:00Z" },
  });
});

describe("changeSeatsAction", () => {
  it("makes a change that charges nothing, with the total of seats and the key of the attempt", async () => {
    mocks.quote.mockResolvedValue(quote(0));
    expect(await changeSeatsAction(4, KEY)).toEqual({
      ok: true,
      scheduled: true,
      effectiveAt: "2026-12-24T00:00:00Z",
    });
    expect(mocks.change).toHaveBeenCalledWith({ at: "token" }, 4, KEY);
  });

  it("never charges: what has to be paid goes through the checkout", async () => {
    mocks.quote.mockResolvedValue(quote(700));
    expect(await changeSeatsAction(5, KEY)).toEqual({
      view: { kind: "refused", reason: "payment_needed" },
    });
    expect(mocks.change).not.toHaveBeenCalled();
  });

  it("says what is over when the people do not fit", async () => {
    mocks.quote.mockResolvedValue(quote(0, over));
    expect(await changeSeatsAction(4, KEY)).toEqual({
      view: { kind: "refused", reason: "plan_over_limit" },
      over,
    });
    expect(mocks.change).not.toHaveBeenCalled();
  });

  it("asks nothing of the backend without the permission or with a number that is not one", async () => {
    for (const bad of [0, 1.5, 100_001, Number.NaN])
      expect(await changeSeatsAction(bad, KEY)).toEqual({ view: { kind: "refused" } });
    expect(await changeSeatsAction(4, "short")).toEqual({ view: { kind: "refused" } });
    mocks.context = { tenancy: "multi", permissions: new Set() };
    expect(await changeSeatsAction(4, KEY)).toEqual({ view: { kind: "forbidden" } });
    expect(await quoteSeatsAction(4)).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.quote).not.toHaveBeenCalled();
  });
});
