import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "accept-language": "es" }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
const { getPurchaseQuote } = await import("./purchase-quote");

interface Asked {
  path: string;
  method: string;
  query: Record<string, unknown>;
  schema: { parse: (value: unknown) => unknown };
}

const DATA = {
  plan_code: "team",
  price_id: 5,
  currency: "USD",
  unit_amount: 700,
  quantity: 6,
  subtotal: 4200,
  discount: 420,
  coupon_code: "SAVE",
  credit: 500,
  total: 0,
  renews_current: false,
  period_start: "2026-12-10T00:00:00Z",
  period_end: null,
  trial: {
    days: 14,
    first_charge_at: "2026-12-24T00:00:00Z",
    first_charge: 3280,
    first_charge_display: "$32.80",
  },
};

beforeEach(() => {
  mocks.request.mockImplementation((asked: Asked) =>
    Promise.resolve({
      ok: true,
      value: asked.schema.parse({ status: { id: 1, message: "ok", http_code: 200 }, data: DATA }),
    }),
  );
});

describe("the quote of a purchase", () => {
  it("asks with the same data as the purchase and reads every amount as it comes", async () => {
    const input = { planCode: "team", priceId: 5, seats: 6, couponCode: "SAVE" };
    const result = await getPurchaseQuote({ at: "token" } as never, input);
    expect(result).toMatchObject({
      ok: true,
      value: {
        subtotal: 4200,
        discount: 420,
        couponCode: "SAVE",
        credit: 500,
        total: 0,
        periodEnd: null,
        trial: { days: 14, firstChargeAt: "2026-12-24T00:00:00Z", firstCharge: 3280 },
      },
    });
    const asked = mocks.request.mock.calls[0]?.[0] as Asked;
    expect(asked.path).toBe("/me/subscription/quote");
    expect(asked.query).toEqual({
      plan_code: "team",
      price_id: 5,
      quantity: 6,
      coupon_code: "SAVE",
    });
  });

  it("sends neither seats nor coupon when there are none", async () => {
    const input = { planCode: "pro", priceId: 2, seats: null, couponCode: null };
    await getPurchaseQuote({ at: "token" } as never, input);
    const asked = mocks.request.mock.calls.at(-1)?.[0] as Asked;
    expect(asked.query).toEqual({ plan_code: "pro", price_id: 2 });
  });
});
