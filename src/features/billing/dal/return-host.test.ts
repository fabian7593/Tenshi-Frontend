import { beforeEach, describe, expect, it, vi } from "vitest";

/** Where a person comes back to after paying at the page of a provider: `return_host` (specs/020-security.md section 8). */

interface Sent {
  method: string;
  path: string;
  body: Record<string, unknown>;
  idempotencyKey: string;
  timeoutMs: number;
}
const mocks = vi.hoisted(() => ({
  site: null as { host: string } | null,
  sent: [] as unknown[],
}));

vi.mock("@/features/site/server", () => ({
  currentCompanySite: () => Promise.resolve(mocks.site),
}));
vi.mock("@/lib/config/server", () => ({ getConfig: () => ({ apiPaymentTimeoutMs: 20_000 }) }));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({
    request: (input: unknown) => {
      mocks.sent.push(input);
      return Promise.resolve({ ok: true, value: { data: { payment: null, subscription: null } } });
    },
  }),
}));

const { payChange, renew, subscribe } = await import("./payments");
const { buyPack } = await import("./pack-order");

type Session = Parameters<typeof subscribe>[0];
const session = { at: "token" } as Session;
const method = { provider: "stripe", flow: "redirect", token: null } as const;

/** Every way to pay, in order: buy, change, pay a period and buy credits. */
async function payInEveryWay(): Promise<Sent[]> {
  await subscribe(
    session,
    { planCode: "pro", priceId: 2, trial: false, method, couponCode: "HOLA" },
    "k1",
  );
  await payChange(session, { priceId: 3, method }, "k2");
  await renew(session, { method }, "k3");
  await buyPack(session, { packId: 4, method }, "k4");
  return mocks.sent as Sent[];
}

beforeEach(() => {
  mocks.site = null;
  mocks.sent = [];
});

describe("the address a payment comes back to", () => {
  it("is the own domain of the company when the person pays there", async () => {
    mocks.site = { host: "app.nube.com" };
    const sent = await payInEveryWay();
    expect(sent.map((call) => [call.path, call.body.return_host])).toEqual([
      ["/me/subscription", "app.nube.com"],
      ["/me/subscription/change", "app.nube.com"],
      ["/me/subscription/renew", "app.nube.com"],
      ["/me/credits/packs/4/purchase", "app.nube.com"],
    ]);
  });

  it("is not even mentioned at the main address", async () => {
    const sent = await payInEveryWay();
    expect(sent).toHaveLength(4);
    for (const call of sent) expect(call.body).not.toHaveProperty("return_host");
  });

  it("changes nothing else of what each call sends", async () => {
    mocks.site = { host: "app.nube.com" };
    const [buy, change, period, pack] = await payInEveryWay();
    const how = { provider: "stripe", flow: "redirect", return_host: "app.nube.com" };
    expect(buy).toMatchObject({ method: "POST", idempotencyKey: "k1", timeoutMs: 20_000 });
    expect(buy?.body).toEqual({ plan_code: "pro", price_id: 2, coupon_code: "HOLA", ...how });
    expect(change?.body).toEqual({ price_id: 3, ...how });
    expect(period?.body).toEqual(how);
    expect(pack?.body).toEqual(how);
  });
});
