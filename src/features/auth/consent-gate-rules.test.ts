import { describe, expect, it } from "vitest";
import {
  GATE_PATH,
  acceptedConsents,
  gateAddress,
  gateCovers,
  pathOfRequest,
} from "./consent-gate-rules";

const missing = [
  { type: "terms", version: "2026-02" },
  { type: "privacy", version: "2026-01" },
];

describe("the gate of the terms", () => {
  it("covers the app pages but leaves the gate, the account and the way back of a payment open", () => {
    expect(gateCovers("/")).toBe(true);
    expect(gateCovers("/billing/plans")).toBe(true);
    expect(gateCovers("/billing/checkout")).toBe(true);
    expect(gateCovers("/account")).toBe(false);
    expect(gateCovers("/account/privacy")).toBe(false);
    expect(gateCovers("/accounting")).toBe(true);
    expect(gateCovers(GATE_PATH)).toBe(false);
    expect(gateCovers("/billing/return")).toBe(false);
    expect(gateCovers("/billing/returned")).toBe(true);
  });

  it("reads the path of the request, and sends back to a safe page after accepting", () => {
    expect(pathOfRequest("/billing/plans?x=1")).toBe("/billing/plans");
    expect(pathOfRequest(null)).toBe("/");
    expect(gateAddress("/billing/plans?x=1")).toBe(
      `${GATE_PATH}?returnTo=${encodeURIComponent("/billing/plans?x=1")}`,
    );
    // Anything that is not a page of the app falls back to the home of the app
    expect(gateAddress("https://evil.example.com")).toBe(
      `${GATE_PATH}?returnTo=${encodeURIComponent("/app")}`,
    );
    expect(gateAddress(null)).toBe(`${GATE_PATH}?returnTo=${encodeURIComponent("/app")}`);
  });

  it("sends the versions the backend named, and only when every text is ticked", () => {
    expect(acceptedConsents(missing, () => true)).toEqual(missing);
    expect(acceptedConsents(missing, (type) => type === "terms")).toBeNull();
    expect(acceptedConsents([], () => true)).toBeNull();
  });
});
