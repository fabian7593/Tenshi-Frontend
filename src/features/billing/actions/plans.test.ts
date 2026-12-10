import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  permissions: ((): string[] => [])(),
  savePlan: vi.fn(),
  savePrice: vi.fn(),
}));

vi.mock("next/cache", () => ({
  revalidatePath: () => undefined,
  revalidateTag: () => undefined,
}));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("en") }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () =>
    Promise.resolve({
      session: { at: "token" },
      context: { permissions: mocks.permissions },
    }),
}));
vi.mock("@/lib/session", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  can: (context: { permissions: string[] }, key: string) => context.permissions.includes(key),
}));
vi.mock("../dal/plans", () => ({
  PLANS_TAG: "plans",
  savePlan: mocks.savePlan,
  savePrice: mocks.savePrice,
  archivePlan: vi.fn(),
  archivePrice: vi.fn(),
}));

import { EMPTY_DRAFT, EMPTY_PRICE } from "../plan-draft";
import { savePlanAction, savePriceAction } from "./plans";

const draft = { ...EMPTY_DRAFT, name: "Pro", code: "pro" };
const sent = (): Record<string, unknown> =>
  mocks.savePlan.mock.calls[0]?.[2] as Record<string, unknown>;

beforeEach(() => {
  vi.clearAllMocks();
  mocks.permissions = ["plan.create", "plan.update", "plan_price.create", "plan_price.update"];
  mocks.savePlan.mockResolvedValue({ ok: true, value: { id: 2, code: "pro" } });
  mocks.savePrice.mockResolvedValue({ ok: true, value: { id: 5 } });
});

describe("savePlanAction", () => {
  it("sends only the translations that changed, and no field at all when none did", async () => {
    const changes = { es: { name: "Profesional" }, ja: { description: null }, "pt-BR": null };
    expect(await savePlanAction(2, draft, changes)).toMatchObject({ ok: true });
    expect(sent().translations).toEqual(changes);

    mocks.savePlan.mockClear();
    await savePlanAction(2, draft, null);
    expect(sent()).not.toHaveProperty("translations");
  });

  it("refuses what is not a translation before calling the backend", async () => {
    for (const wrong of [
      "es",
      { es: { name: "x".repeat(151) } },
      { es: { price: "1" } },
      { "../": { name: "x" } },
    ])
      expect((await savePlanAction(2, draft, wrong)).view?.kind).toBe("refused");
    expect(mocks.savePlan).not.toHaveBeenCalled();
  });

  it("needs its permission", async () => {
    mocks.permissions = [];
    expect((await savePlanAction(2, draft, null)).view?.kind).toBe("forbidden");
    expect(mocks.savePlan).not.toHaveBeenCalled();
  });
});

describe("savePriceAction", () => {
  it("always says whether the price is per person, because an edit writes the whole price again", async () => {
    await savePriceAction(2, 5, { ...EMPTY_PRICE, amount: "7", perSeat: true }, "USD");
    expect(mocks.savePrice.mock.calls[0]?.[2]).toMatchObject({ amount: 700, per_seat: true });
    await savePriceAction(2, 5, { ...EMPTY_PRICE, amount: "7" }, "USD");
    expect(mocks.savePrice.mock.calls[1]?.[2]).toMatchObject({ per_seat: false });
  });
});
