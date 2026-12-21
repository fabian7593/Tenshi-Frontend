import { describe, expect, it } from "vitest";
import { openTicket, signTicket } from "./ticket";

const KEY = "cc_Q2hhdEZvckN1c3RvbWVyc0V4YW1wbGUx";
const now = 1_800_000_000_000;
const first = { id: "k1", key: Buffer.alloc(32, 1) };
const second = { id: "k2", key: Buffer.alloc(32, 2) };

describe("the ticket of a page of a visitor", () => {
  it("opens what it signed", () => {
    const value = signTicket({ key: KEY, origin: "https://shop.example.com" }, [first], now);
    expect(openTicket(value, [first], now + 1000)).toEqual({
      key: KEY,
      origin: "https://shop.example.com",
    });
  });

  it("refuses a ticket that was changed: another website, another chat, another signature", () => {
    const value = signTicket({ key: KEY, origin: "https://shop.example.com" }, [first], now);
    const [id, , signature] = value.split(".");
    const forged = Buffer.from(
      JSON.stringify({ k: KEY, o: "https://evil.example.net", e: now + 60_000 }),
    ).toString("base64url");
    expect(openTicket(`${id}.${forged}.${signature}`, [first], now)).toBeNull();
    expect(openTicket(`${value}x`, [first], now)).toBeNull();
    expect(openTicket(value.replace(/^k1/, "k2"), [first, second], now)).toBeNull();
  });

  it("refuses what is not a ticket", () => {
    for (const value of [null, 3, "", "a.b", "a.b.c.d", "k1.!!!.sig", "x".repeat(1001)])
      expect(openTicket(value, [first], now)).toBeNull();
  });

  it("expires after twelve hours", () => {
    const value = signTicket({ key: KEY, origin: "hosted" }, [first], now);
    expect(openTicket(value, [first], now + 11 * 3600_000)).not.toBeNull();
    expect(openTicket(value, [first], now + 13 * 3600_000)).toBeNull();
  });

  it("keeps working while the keys rotate, and stops when its key is gone", () => {
    const value = signTicket({ key: KEY, origin: "hosted" }, [first], now);
    expect(openTicket(value, [second, first], now)).not.toBeNull();
    expect(openTicket(value, [second], now)).toBeNull();
    expect(() => signTicket({ key: KEY, origin: "hosted" }, [], now)).toThrow();
  });
});
