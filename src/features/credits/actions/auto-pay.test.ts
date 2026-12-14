import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({}))(),
  request: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));

import { retryAutoPayAction, saveAutoPayAction } from "./auto-pay";

const answer = {
  setting: {
    mode: "top_up",
    is_active: true,
    pack_id: 1,
    threshold: 200,
    max_per_month: 3,
    overage_limit: 0,
    owed: 0,
    charges_this_month: 1,
    paused: false,
    pause_reason: null,
  },
  options: {
    top_up: { available: true, max_per_month: 10 },
    overage: { available: false, plan_max: 0 },
    card: { provider: "stripe", brand: "visa", last4: "4242", chargeable: true },
  },
};

const company = (permissions: string[]) => ({
  tenancy: "multi",
  modules: new Set(["credits", "billing"]),
  permissions: new Map(permissions.map((key) => [key, "all"] as const)),
});

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = company(["organization.billing"]);
  mocks.request.mockResolvedValue({ ok: true, value: { data: answer } });
});

describe("saveAutoPayAction", () => {
  it("chooses the top-up and answers the choice the backend reports", async () => {
    const body = { mode: "top_up", pack_id: 1, threshold: 200, max_per_month: 3 };
    const result = await saveAutoPayAction(body);
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "PUT", path: "/me/credits/auto-pay", body }),
    );
    expect(result).toMatchObject({
      ok: true,
      autoPay: { mode: "top_up", threshold: 200, chargesThisMonth: 1, topUpMax: 10 },
    });
  });

  it("null turns it off with a DELETE", async () => {
    await saveAutoPayAction(null);
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "DELETE", path: "/me/credits/auto-pay" }),
    );
  });

  it("refuses a member without the billing and a body the backend would not take", async () => {
    expect(await saveAutoPayAction({ mode: "overage", pack_id: 1, overage_limit: 0 })).toEqual({
      view: { kind: "refused" },
    });
    mocks.context = company([]);
    expect(await saveAutoPayAction(null)).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.request).not.toHaveBeenCalled();
  });
});

describe("retryAutoPayAction", () => {
  it("charges again what failed", async () => {
    expect(await retryAutoPayAction()).toEqual({ ok: true });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "POST", path: "/me/credits/auto-pay/retry" }),
    );
  });
});
