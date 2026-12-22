import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({}))(),
  request: vi.fn(),
  zone: vi.fn(() => Promise.resolve("UTC")),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("next-intl/server", () => ({
  getTimeZone: mocks.zone,
  getLocale: () => Promise.resolve("en"),
}));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
vi.mock("@/lib/session", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  can: (context: { permissions?: string[] }, key: string) =>
    context.permissions?.includes(key) === true,
}));

import { changeGiftAction, giveSubscriptionAction } from "./subscriptions-admin";

const body = (): unknown => (mocks.request.mock.calls[0]?.[0] as { body: unknown }).body;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { tenancy: "multi", permissions: ["subscription.create"] };
  mocks.request.mockResolvedValue({
    ok: true,
    value: {
      data: {
        id: 1,
        plan_code: "pro",
        status: "active",
        current_period_start: "2026-12-09T00:00:00Z",
        current_period_end: "2027-01-09T00:00:00Z",
        cancel_at_period_end: false,
        has_saved_payment_method: false,
        renews_automatically: false,
        complimentary: true,
        ends_at: null,
      },
    },
  });
});

describe("giveSubscriptionAction", () => {
  it("sends one shape only: no end, a last day, or nothing for one period", async () => {
    expect(await giveSubscriptionAction("company", "org-1", "pro", "forever", "")).toEqual({
      ok: true,
    });
    expect(body()).toEqual({ plan_code: "pro", organization_id: "org-1", forever: true });

    mocks.request.mockClear();
    await giveSubscriptionAction("company", "org-1", "pro", "until", "2099-06-30");
    expect(body()).toEqual({
      plan_code: "pro",
      organization_id: "org-1",
      current_period_end: "2099-06-30T23:59:59.000Z",
    });

    mocks.request.mockClear();
    // A day left over from another choice is not sent
    await giveSubscriptionAction("company", "org-1", "pro", "period", "2099-06-30");
    expect(body()).toEqual({ plan_code: "pro", organization_id: "org-1" });
  });

  it("ends on the day that was typed, as the customer reads it", async () => {
    mocks.zone.mockResolvedValueOnce("America/Costa_Rica");
    await giveSubscriptionAction("company", "org-1", "pro", "until", "2099-06-30");
    expect(body()).toMatchObject({ current_period_end: "2099-07-01T05:59:59.000Z" });
  });

  it("gives the seats with the plan only when somebody wrote them", async () => {
    await giveSubscriptionAction("company", "org-1", "pro", "forever", "", 10);
    expect(body()).toMatchObject({ plan_code: "pro", quantity: 10 });
    mocks.request.mockClear();
    const refused = { view: { kind: "refused" } };
    for (const seats of [0, 2.5, 100_001])
      expect(await giveSubscriptionAction("company", "org-1", "pro", "forever", "", seats)).toEqual(
        refused,
      );
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("gives to a user in a single-company app", async () => {
    mocks.context = { tenancy: "single", permissions: ["subscription.create"] };
    await giveSubscriptionAction("user", "u-1", "pro", "forever", "");
    expect(body()).toEqual({ plan_code: "pro", user_id: "u-1", forever: true });
  });

  it("refuses what it does not know before calling the backend", async () => {
    const refused = { view: { kind: "refused" } };
    expect(await giveSubscriptionAction("user", "u-1", "pro", "forever", "")).toEqual(refused);
    expect(await giveSubscriptionAction("company", "org-1", "pro", "always" as never, "")).toEqual(
      refused,
    );
    expect(await giveSubscriptionAction("company", "org-1", "pro", "until", "2020-01-01")).toEqual(
      refused,
    );
    expect(await giveSubscriptionAction("company", "org-1", "pro", "until", "")).toEqual(refused);
    mocks.context = { tenancy: "multi", permissions: [] };
    expect(await giveSubscriptionAction("company", "org-1", "pro", "forever", "")).toEqual({
      view: { kind: "forbidden" },
    });
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("passes the fields the backend refused, as codes", async () => {
    mocks.request.mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 400,
        message: null,
        retryAfter: null,
        body: { data: { errors: [{ field: "current_period_end", code: "out_of_range" }] } },
      },
    });
    const result = await giveSubscriptionAction("company", "org-1", "pro", "forever", "");
    expect(result.view?.issues?.[0]).toMatchObject({
      field: "current_period_end",
      code: "out_of_range",
    });
  });
});

describe("changeGiftAction", () => {
  it("sends only what changed, and null takes the seats away", async () => {
    mocks.context = { tenancy: "multi", permissions: ["subscription.update"] };
    expect(await changeGiftAction(7, { seats: 15 })).toEqual({ ok: true });
    expect(body()).toEqual({ quantity: 15 });
    mocks.request.mockClear();
    await changeGiftAction(7, { planCode: "team", seats: null });
    expect(body()).toEqual({ plan_code: "team", quantity: null });
    mocks.request.mockClear();
    expect(await changeGiftAction(7, { seats: 0 })).toEqual({ view: { kind: "refused" } });
    expect(await changeGiftAction(7, { planCode: "No good" })).toEqual({
      view: { kind: "refused" },
    });
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("says that a paid plan is changed by who pays it", async () => {
    mocks.context = { tenancy: "multi", permissions: ["subscription.update"] };
    mocks.request.mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 409,
        message: null,
        retryAfter: null,
        body: { data: { reason: "paid_subscription", errors: [] } },
      },
    });
    const result = await changeGiftAction(7, { planCode: "team" });
    expect(result.view?.reason).toBe("paid_subscription");
  });
});
