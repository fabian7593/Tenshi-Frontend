import { describe, expect, it } from "vitest";
import { deviceOf } from "./device-of";

describe("the device of a session", () => {
  it("is the words of the backend, and nothing when it knows none", () => {
    expect(deviceOf({ device: "Chrome · Windows", user_agent: "Mozilla/5.0 ..." })).toBe(
      "Chrome · Windows",
    );
    expect(deviceOf({ device: null, user_agent: "node" })).toBe("");
  });

  it("is the raw text only when the backend sends no words at all", () => {
    expect(deviceOf({ user_agent: "Firefox" })).toBe("Firefox");
    expect(deviceOf({})).toBe("");
  });
});
