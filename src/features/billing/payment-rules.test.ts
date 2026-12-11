import { describe, expect, it } from "vitest";
import {
  isSettled,
  nextActionOf,
  offersTestCards,
  outcomeOf,
  safeRedirectUrl,
  type PaymentView,
  type ProviderView,
} from "./payment-rules";
import {
  attemptAfter,
  attemptFor,
  attemptSlot,
  parseAttempt,
  serializeAttempt,
  type Attempt,
} from "./attempt-rules";
import { methodsOf } from "./provider-adapters";

const payment = (status: string, extra: Partial<PaymentView> = {}): PaymentView => ({
  id: 1,
  reference: "PAY-ABCD1234",
  status,
  amount: 1900,
  currency: "USD",
  provider: "stripe",
  purpose: "subscription",
  failureReason: null,
  succeededAt: null,
  ...extra,
});
const NONE = nextActionOf({ type: "none" });
const provider = (name: string, flows: string[], savesCardForTrial = true): ProviderView => ({
  name,
  flows,
  renewsAutomatically: true,
  savesCardForTrial,
  publicConfig: null,
});

describe("what an answer of the backend means", () => {
  it("is a success only when the backend says succeeded", () => {
    expect(outcomeOf(payment("succeeded"), NONE).kind).toBe("done");
    for (const status of ["pending", "processing", "requires_action"]) {
      expect(outcomeOf(payment(status), NONE).kind).not.toBe("done");
    }
    // A status the web does not know is never read as a success
    expect(outcomeOf(payment("paid"), NONE).kind).not.toBe("done");
    expect(outcomeOf(null, NONE).kind).toBe("failed");
  });

  it("never reads a refunded payment as a success: it is neutral", () => {
    for (const status of ["refunded", "partially_refunded"]) {
      expect(outcomeOf(payment(status), NONE).kind).not.toBe("done");
      expect(outcomeOf(payment(status), NONE)).toMatchObject({ kind: "refunded" });
      expect(isSettled(status)).toBe(true);
    }
    expect(isSettled("pending")).toBe(false);
    expect(isSettled("unknown")).toBe(false);
  });

  it("reads an answer with a subscription and no payment as done (nothing was to be charged), not as a failure", () => {
    expect(outcomeOf(null, NONE, true)).toEqual({ kind: "done", payment: null });
    expect(outcomeOf(null, NONE, false).kind).toBe("failed");
  });

  it("follows a redirect only to a safe address", () => {
    const redirect = (url: string | null) =>
      outcomeOf(payment("pending"), nextActionOf({ type: "redirect", url }));
    expect(redirect("https://pay.example.com/x")).toMatchObject({ kind: "redirect" });
    expect(redirect("javascript:alert(1)").kind).toBe("unavailable");
    expect(redirect("http://pay.example.com/x").kind).toBe("unavailable");
    expect(redirect(null).kind).toBe("unavailable");
    expect(safeRedirectUrl("http://localhost:3101/billing/return?payment=PAY-1")).not.toBeNull();
  });

  it("opens 3-D Secure with the secret when there is one, and on the page of the bank when there is only an address", () => {
    const pay = payment("requires_action");
    expect(
      outcomeOf(
        pay,
        nextActionOf({
          type: "authenticate",
          client_secret: "pi_1_secret",
          publishable_key: "pk_test_x",
        }),
      ),
    ).toMatchObject({
      kind: "authenticate",
      clientSecret: "pi_1_secret",
      publishableKey: "pk_test_x",
    });
    expect(
      outcomeOf(pay, nextActionOf({ type: "authenticate", url: "https://bank.example.com/3ds" })),
    ).toMatchObject({ kind: "redirect", url: "https://bank.example.com/3ds" });
    expect(outcomeOf(pay, nextActionOf({ type: "authenticate" })).kind).toBe("unavailable");
  });

  it("draws an embedded form with a secret, a token or a safe frame address, and nothing else", () => {
    const pay = payment("requires_action");
    expect(
      outcomeOf(
        pay,
        nextActionOf({ type: "embedded", client_secret: "pi_1_secret", publishable_key: "pk" }),
      ).kind,
    ).toBe("embedded");
    expect(
      outcomeOf(
        pay,
        nextActionOf({
          type: "embedded",
          iframe_url: "http://localhost:4020/payments/fake/checkout/embedded?payment=x",
        }),
      ),
    ).toMatchObject({
      kind: "embedded",
      iframeUrl: "http://localhost:4020/payments/fake/checkout/embedded?payment=x",
    });
    expect(
      outcomeOf(pay, nextActionOf({ type: "embedded", iframe_url: "javascript:alert(1)" })).kind,
    ).toBe("unavailable");
    expect(outcomeOf(pay, nextActionOf({ type: "embedded" })).kind).toBe("unavailable");
  });

  it("shows the instructions of a transfer, and is never a success until the backend says succeeded", () => {
    const manual = nextActionOf({
      type: "manual_instructions",
      method: "bank_transfer",
      reference: "PAY-ABCD1234",
      amount: 1900,
      currency: "USD",
      amount_display: "$19.00",
      instructions: { bank: "Banco X", account: 123 },
    });
    expect(outcomeOf(payment("requires_action"), manual)).toMatchObject({
      kind: "manual",
      instructions: {
        reference: "PAY-ABCD1234",
        fields: [
          { key: "bank", value: "Banco X" },
          { key: "account", value: "123" },
        ],
      },
    });
    // The same answer once the backend says succeeded is a success, and a failed one is a failure
    expect(outcomeOf(payment("succeeded"), manual).kind).toBe("done");
    expect(outcomeOf(payment("failed"), manual).kind).toBe("failed");
    // No reference to write: nothing to show
    expect(
      outcomeOf(payment("requires_action"), nextActionOf({ type: "manual_instructions" })).kind,
    ).toBe("unavailable");
    expect(outcomeOf(payment("requires_action"), nextActionOf({ type: "weird" })).kind).toBe(
      "unavailable",
    );
  });

  it("keeps the reason of a failure, and tells the customer not to pay again on unknown", () => {
    expect(outcomeOf(payment("failed", { failureReason: "card_declined" }), NONE)).toMatchObject({
      kind: "failed",
      reason: "card_declined",
    });
    expect(outcomeOf(payment("unknown"), NONE)).toEqual({
      kind: "unknown",
      reference: "PAY-ABCD1234",
    });
    expect(outcomeOf(payment("pending"), NONE).kind).toBe("waiting");
  });
});

describe("the methods to pay with", () => {
  it("puts the cards first, then PayPal, and leaves out what cannot be paid here yet", () => {
    const methods = methodsOf(
      [
        provider("paypal", ["redirect"], false),
        provider("tilopay", ["redirect"]),
        provider("stripe", ["redirect", "embedded"]),
        provider("mystery", ["embedded"]),
        provider("fake", ["direct", "redirect"]),
      ],
      { savesCard: false },
    );
    expect(methods.map((method) => method.provider)).toEqual([
      "stripe",
      "tilopay",
      "paypal",
      "fake",
    ]);
    expect(offersTestCards(methods)).toBe(true);
  });

  it("offers no test cards when the backend does not have the fake provider", () => {
    const methods = methodsOf([provider("stripe", ["redirect"])], { savesCard: false });
    expect(offersTestCards(methods)).toBe(false);
  });

  it("offers only providers that can save a card for a trial with the card at the start", () => {
    const methods = methodsOf(
      [provider("stripe", ["redirect"]), provider("paypal", ["redirect"], false)],
      { savesCard: true },
    );
    expect(methods.map((method) => method.provider)).toEqual(["stripe"]);
  });

  it("uses the hosted page of the fake provider when it has no direct flow either", () => {
    expect(methodsOf([provider("fake", ["direct"])], { savesCard: false })[0]?.flow).toBe("direct");
    expect(methodsOf([provider("fake", ["embedded"])], { savesCard: false })).toEqual([]);
  });
});

describe("the attempt: one key tied to its data", () => {
  const FIRST = {
    provider: "fake",
    flow: "direct",
    token: "fake_tok_timeout",
    coupon: null,
  } as const;
  const OTHER = { provider: "stripe", flow: "redirect", token: null, coupon: null } as const;

  it("makes one key and reuses it, with the SAME data, while no answer came back", () => {
    let made = 0;
    const make = () => `key-${String(++made)}0000`;
    const first = attemptFor(null, FIRST, make);
    expect(first).toEqual({ key: "key-10000", data: FIRST });
    // The form says something else now (another provider): the attempt that was lost is repeated as it was
    const again = attemptFor(first, OTHER, make);
    expect(again).toEqual(first);
    expect(made).toBe(1);
  });

  it("keeps the attempt only after a lost answer; any clear answer ends it", () => {
    const attempt: Attempt = { key: "old-key-0000", data: FIRST };
    expect(attemptAfter(attempt, "lost")).toBe(attempt);
    expect(attemptAfter(attempt, "answered")).toBeNull();
    // The next attempt after an answer starts with nothing saved, so it gets a NEW key and the new data
    expect(attemptFor(attemptAfter(attempt, "answered"), OTHER, () => "new-key-0000")).toEqual({
      key: "new-key-0000",
      data: OTHER,
    });
  });

  it("is kept in the tab and read back exactly, and anything else in the tab is dropped", () => {
    const attempt: Attempt = { key: "attempt-0001", data: FIRST };
    expect(parseAttempt(serializeAttempt(attempt))).toEqual(attempt);
    expect(parseAttempt(null)).toBeNull();
    expect(parseAttempt("not json")).toBeNull();
    expect(parseAttempt(JSON.stringify({ key: "short", data: FIRST }))).toBeNull();
    expect(
      parseAttempt(JSON.stringify({ key: "attempt-0001", data: { ...FIRST, flow: "x" } })),
    ).toBeNull();
    expect(
      parseAttempt(JSON.stringify({ key: "attempt-0001", data: { ...FIRST, token: "card-4242" } })),
    ).toBeNull();
  });

  it("has one place per checkout, so another plan has its own attempt", () => {
    const of = (mark: string, kind: string, planCode: string | null, priceId: number | null) =>
      attemptSlot({ mark, kind, planCode, priceId });
    const agency = of("7/acme", "buy", "agency", 3);
    expect(agency).toBe(of("7/acme", "buy", "agency", 3));
    expect(agency).not.toBe(of("7/acme", "buy", "pro", 2));
    expect(agency).not.toBe(of("7/acme", "renew", null, null));
    // Another company of the same person: its attempt is another one
    expect(agency).not.toBe(of("7/globex", "buy", "agency", 3));
  });
});
