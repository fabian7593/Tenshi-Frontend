import { describe, expect, it } from "vitest";
import { badgeText, internalPath } from "./bell-url";

describe("internalPath", () => {
  it("follows only paths of this site", () => {
    expect(internalPath("/platform/notification/3")).toBe("/platform/notification/3");
    expect(internalPath(" /account ")).toBe("/account");
    for (const bad of [
      null,
      undefined,
      "",
      "https://example.com/x",
      "//example.com",
      "/\\example.com",
      "javascript:alert(1)",
      "/a\nb",
    ])
      expect(internalPath(bad)).toBeNull();
  });
});

describe("badgeText", () => {
  it("is empty without unread, the number up to 9 and 9+ above", () => {
    expect(badgeText(0)).toBe("");
    expect(badgeText(-1)).toBe("");
    expect(badgeText(9)).toBe("9");
    expect(badgeText(10)).toBe("9+");
  });
});
