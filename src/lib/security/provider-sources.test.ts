import { describe, expect, it } from "vitest";
import { buildCsp } from "./csp";
import { isCheckoutPath, sourcesFor } from "./provider-sources";

const BACKEND = "http://localhost:4020";

describe("what the checkout opens in the policy", () => {
  it("opens the domains of Stripe only when the backend offers it with the embedded flow", () => {
    expect(sourcesFor([{ name: "stripe", flows: ["redirect"] }], BACKEND)).toBeNull();
    const extra = sourcesFor([{ name: "stripe", flows: ["redirect", "embedded"] }], BACKEND);
    expect(extra?.script).toEqual(["https://js.stripe.com"]);
    expect(extra?.frame).toEqual(["https://js.stripe.com", "https://hooks.stripe.com"]);
    expect(extra?.connect).toContain("https://api.stripe.com");
  });

  it("opens only the origin of the backend for the test provider, and nothing for the hosted ones", () => {
    const extra = sourcesFor([{ name: "fake", flows: ["redirect", "embedded"] }], BACKEND);
    expect(extra).toEqual({ script: [], frame: [BACKEND], connect: [] });
    expect(sourcesFor([{ name: "fake", flows: ["redirect"] }], BACKEND)).toBeNull();
    expect(
      sourcesFor(
        [
          { name: "paypal", flows: ["redirect"] },
          { name: "tilopay", flows: ["redirect", "embedded"] },
          { name: "manual", flows: ["manual"] },
        ],
        BACKEND,
      ),
    ).toBeNull();
  });

  it("is only for the routes of the checkout", () => {
    expect(isCheckoutPath("/billing/checkout")).toBe(true);
    expect(isCheckoutPath("/billing/return")).toBe(true);
    expect(isCheckoutPath("/billing/return/")).toBe(true);
    for (const path of ["/billing", "/billing/payments", "/", "/account", "/billing/checkout/x"])
      expect(isCheckoutPath(path)).toBe(false);
  });

  it("writes the extra sources into the policy, and keeps the strict one when there are none", () => {
    const strict = buildCsp({ nonce: "N", development: false, upgradeInsecure: true, extra: null });
    expect(strict).not.toContain("stripe");
    expect(strict).not.toContain("frame-src");
    const extra = sourcesFor([{ name: "stripe", flows: ["embedded"] }], BACKEND);
    const open = buildCsp({ nonce: "N", development: false, upgradeInsecure: true, extra });
    expect(open).toContain("script-src 'self' 'nonce-N' 'strict-dynamic' https://js.stripe.com");
    expect(open).toContain("frame-src 'self' https://js.stripe.com https://hooks.stripe.com");
    expect(open).toContain("connect-src 'self' https://api.stripe.com");
    expect(open).toContain("frame-ancestors 'none'");
  });
});
