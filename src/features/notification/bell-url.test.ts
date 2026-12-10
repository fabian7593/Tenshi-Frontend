import { describe, expect, it } from "vitest";
import { badgeText, internalPath, notificationPath } from "./bell-url";

describe("notificationPath", () => {
  it("follows the backend's own link first, and a page of its code when it sends none", () => {
    expect(
      notificationPath({ action_url: "/org/clients", notification_code: "PLAN_FIT_PAUSED" }),
    ).toBe("/org/clients");
    expect(notificationPath({ action_url: null, notification_code: "PLAN_FIT_PAUSED" })).toBe(
      "/billing/plans",
    );
    expect(notificationPath({ notification_code: "PLAN_FIT_MEMBER_PAUSED" })).toBe(
      "/account/companies",
    );
    // A link of another site is never followed, not even to fall back
    expect(
      notificationPath({ action_url: "https://example.com", notification_code: "OTHER" }),
    ).toBeNull();
    expect(notificationPath({ notification_code: "toString" })).toBeNull();
    expect(notificationPath({})).toBeNull();
  });
});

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
