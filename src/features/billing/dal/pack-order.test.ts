import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/config/server", () => ({ getConfig: () => ({}) }));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "accept-language": "es" }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
const { findPackOnSale } = await import("./pack-order");

const PACK = { id: 2, name: "Pro", credits: 1000, price: 700, currency: "USD", is_active: true };
const QUOTE = {
  pack_id: 2,
  credits: 1000,
  currency: "USD",
  price: 700,
  price_display: "7.00",
  discount: 70,
  discount_display: "0.70",
  coupon_code: "WELCOME10",
  total: 630,
  total_display: "6.30",
};

interface Asked {
  path: string;
  schema: { parse: (value: unknown) => unknown };
}

/** The backend answers the packs on sale and the quote; a status instead of a quote refuses it. */
function backend(quote: typeof QUOTE | number) {
  mocks.request.mockImplementation((asked: Asked) => {
    const data = asked.path === "/me/credits/packs" ? [PACK] : quote;
    if (typeof data === "number")
      return Promise.resolve({ ok: false, error: { kind: "http", status: data } });
    const status = { id: 1, message: "ok", http_code: 200 };
    return Promise.resolve({ ok: true, value: asked.schema.parse({ status, data }) });
  });
}
const find = (id: number) => findPackOnSale({ at: "token" } as never, id);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("the pack a checkout of credits points at", () => {
  it("has the name it is sold with and what the backend says it would charge now, with the coupon redeemed", async () => {
    backend(QUOTE);
    expect(await find(2)).toEqual({
      ok: true,
      value: {
        name: "Pro",
        credits: 1000,
        currency: "USD",
        price: 700,
        discount: 70,
        couponCode: "WELCOME10",
        total: 630,
      },
    });
    const paths = mocks.request.mock.calls.map(([asked]) => (asked as Asked).path);
    expect(paths.sort()).toEqual(["/me/credits/packs", "/me/credits/packs/2/quote"]);
  });

  it("is none when it is not on sale, or stopped being it a moment ago", async () => {
    backend(QUOTE);
    expect(await find(9)).toEqual({ ok: true, value: null });
    backend(404);
    expect(await find(2)).toEqual({ ok: true, value: null });
  });

  it("is never shown without its total: a quote that failed is a page that could not load", async () => {
    backend(500);
    expect(await find(2)).toMatchObject({ ok: false });
  });
});
