import { describe, expect, it } from "vitest";
import { canHideClosing, closingStamp, isClosingHidden } from "./closing-hidden";

const NOW = Date.parse("2026-12-05T12:00:00.000Z");
const DAY = 86_400_000;
const inDays = (days: number): string => new Date(NOW + days * DAY).toISOString();

describe("closing notice that can be hidden", () => {
  it("can be hidden only while the closing is more than 7 days away", () => {
    expect(canHideClosing(inDays(30), NOW)).toBe(true);
    expect(canHideClosing(inDays(7.5), NOW)).toBe(true);
    expect(canHideClosing(inDays(7), NOW)).toBe(false);
    expect(canHideClosing(inDays(3), NOW)).toBe(false);
    expect(canHideClosing(inDays(-1), NOW)).toBe(false);
    expect(canHideClosing("not a date", NOW)).toBe(false);
  });

  it("stays hidden for the same closing date", () => {
    const date = inDays(30);
    expect(isClosingHidden(date, closingStamp(date), NOW)).toBe(true);
  });

  it("shows again when the closing date changes", () => {
    expect(isClosingHidden(inDays(40), closingStamp(inDays(30)), NOW)).toBe(false);
  });

  it("shows without a cookie", () => {
    expect(isClosingHidden(inDays(30), null, NOW)).toBe(false);
  });

  it("always shows in the last 7 days, even with the cookie", () => {
    const date = inDays(5);
    expect(isClosingHidden(date, closingStamp(date), NOW)).toBe(false);
  });
});
