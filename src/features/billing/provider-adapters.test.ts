import { describe, expect, it } from "vitest";
import { isManualMethod, methodsOf, resolveOutcome } from "./provider-adapters";
import type { ProviderView } from "./payment-rules";

const provider = (
  name: string,
  flows: string[],
  extra: Partial<ProviderView> = {},
): ProviderView => ({
  name,
  flows,
  renewsAutomatically: true,
  savesCardForTrial: true,
  publicConfig: null,
  ...extra,
});
const KEY = { publishable_key: "pk_test_x" };

describe("the adapter of each provider", () => {
  it("puts the card first, PayPal next, the test provider after and the transfer last", () => {
    const methods = methodsOf(
      [
        provider("manual", ["manual"], { savesCardForTrial: false, renewsAutomatically: false }),
        provider("paypal", ["redirect"]),
        provider("fake", ["redirect", "embedded", "direct"]),
        provider("stripe", ["redirect"]),
        provider("tilopay", ["redirect"]),
      ],
      { savesCard: false },
    );
    expect(methods.map((method) => method.provider)).toEqual([
      "stripe",
      "tilopay",
      "paypal",
      "fake",
      "manual",
    ]);
  });

  it("uses the Payment Element of Stripe only with its publishable key, else the hosted page", () => {
    const withKey = methodsOf(
      [provider("stripe", ["redirect", "embedded"], { publicConfig: KEY })],
      {
        savesCard: false,
      },
    );
    expect(withKey[0]).toMatchObject({ provider: "stripe", flow: "embedded", publicConfig: KEY });
    const noKey = methodsOf([provider("stripe", ["redirect", "embedded"])], { savesCard: false });
    expect(noKey[0]).toMatchObject({ flow: "redirect", publicConfig: null });
    const emptyKey = methodsOf(
      [provider("stripe", ["redirect", "embedded"], { publicConfig: { publishable_key: "" } })],
      { savesCard: false },
    );
    expect(emptyKey[0]?.flow).toBe("redirect");
  });

  it("keeps a trial with the card on the hosted page and never offers the transfer for it", () => {
    const methods = methodsOf(
      [
        provider("stripe", ["redirect", "embedded"], { publicConfig: KEY }),
        provider("manual", ["manual"], { savesCardForTrial: false }),
      ],
      { savesCard: true },
    );
    expect(methods.map((method) => [method.provider, method.flow])).toEqual([
      ["stripe", "redirect"],
    ]);
  });

  it("leaves out the transfer while the saved card is tried again: it takes days, and both would be charged", () => {
    const providers = [provider("stripe", ["redirect"]), provider("manual", ["manual"])];
    const names = (needs: { savesCard: boolean; atOnce?: boolean }) =>
      methodsOf(providers, needs).map((method) => method.provider);
    expect(names({ savesCard: false })).toEqual(["stripe", "manual"]);
    expect(names({ savesCard: false, atOnce: true })).toEqual(["stripe"]);
  });

  it("never picks a flow the backend does not list (PayPal and Tilopay stay on their hosted page)", () => {
    expect(methodsOf([provider("paypal", ["embedded"])], { savesCard: false })).toEqual([]);
    expect(
      methodsOf([provider("tilopay", ["redirect", "embedded"])], { savesCard: false })[0]?.flow,
    ).toBe("redirect");
    expect(methodsOf([provider("manual", ["redirect"])], { savesCard: false })).toEqual([]);
  });

  it("offers an unknown provider only when it has a hosted page", () => {
    expect(methodsOf([provider("newpay", ["redirect"])], { savesCard: false })[0]?.flow).toBe(
      "redirect",
    );
    expect(methodsOf([provider("newpay", ["embedded"])], { savesCard: false })).toEqual([]);
  });

  it("says which method is a transfer", () => {
    const [manual] = methodsOf([provider("manual", ["manual"])], { savesCard: false });
    expect(manual !== undefined && isManualMethod(manual)).toBe(true);
  });
});

describe("the authentication of a payment", () => {
  const pay = {
    id: 1,
    reference: "PAY-1",
    status: "requires_action",
    amount: 1900,
    currency: "USD",
    provider: "stripe",
    purpose: "subscription",
    failureReason: null,
    succeededAt: null,
  };
  const auth = (over: Record<string, unknown> = {}) =>
    ({
      kind: "authenticate",
      payment: pay,
      provider: "stripe",
      clientSecret: "pi_secret",
      publishableKey: null,
      url: null,
      ...over,
    }) as never;
  const stripe = methodsOf(
    [
      provider("stripe", ["redirect", "embedded"], {
        publicConfig: { publishable_key: "pk_test_x" },
      }),
    ],
    { savesCard: false },
  );

  it("takes the key of the provider's public values when the answer carries none", () => {
    expect(resolveOutcome(auth(), stripe)).toMatchObject({
      kind: "authenticate",
      publishableKey: "pk_test_x",
    });
  });

  it("goes by the address when the provider has no SDK (the secret of the test provider means nothing to one)", () => {
    const fake = methodsOf([provider("fake", ["redirect", "direct"])], { savesCard: false });
    expect(
      resolveOutcome(
        auth({
          provider: "fake",
          url: "http://localhost:4020/payments/fake/checkout/3ds?payment=x",
        }),
        fake,
      ),
    ).toMatchObject({
      kind: "redirect",
      url: "http://localhost:4020/payments/fake/checkout/3ds?payment=x",
    });
    expect(resolveOutcome(auth({ provider: "fake" }), fake).kind).toBe("unavailable");
    expect(resolveOutcome(auth({ provider: "fake", url: "javascript:alert(1)" }), fake).kind).toBe(
      "unavailable",
    );
  });

  it("leaves every other answer as it is", () => {
    const done = { kind: "done", payment: pay } as never;
    expect(resolveOutcome(done, stripe)).toBe(done);
  });
});
