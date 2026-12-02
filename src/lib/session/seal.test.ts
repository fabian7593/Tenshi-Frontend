import { createCipheriv, hkdfSync, randomBytes } from "node:crypto";
import { describe, expect, it } from "vitest";
import { key } from "../../../test/helpers";
import { seal, unseal } from "./seal";

const now = 1_700_000_000_000;

describe("seal and unseal", () => {
  it("round-trips data with the first key", () => {
    const keys = [key("v2"), key("v1")];
    const token = seal("session", { a: 1 }, { keys, ttlSeconds: 60, now });
    expect(token.startsWith("v1.v2.")).toBe(true);
    const opened = unseal("session", token, { keys, now: now + 1000 });
    expect(opened).toEqual({
      ok: true,
      value: { data: { a: 1 }, rotated: false, expiresAt: now + 60_000 },
    });
  });

  it("never repeats the same text for the same data (random IV)", () => {
    const keys = [key("v1")];
    expect(seal("session", 1, { keys, ttlSeconds: 60 })).not.toBe(
      seal("session", 1, { keys, ttlSeconds: 60 }),
    );
  });

  it("opens with an older key and says it was rotated", () => {
    const old = key("v1");
    const token = seal("session", "x", { keys: [old], ttlSeconds: 60, now });
    const opened = unseal("session", token, { keys: [key("v2"), old], now });
    expect(opened.ok && opened.value.rotated).toBe(true);
  });

  it("refuses an unknown key id, a wrong purpose, tampering and expiry", () => {
    const keys = [key("v1")];
    const token = seal("session", "x", { keys, ttlSeconds: 60, now });
    expect(unseal("session", token, { keys: [key("v9")], now })).toEqual({
      ok: false,
      error: "unknown_key",
    });
    expect(unseal("two-factor", token, { keys, now })).toEqual({ ok: false, error: "tampered" });
    const [version, id, body] = token.split(".");
    const flipped = `${version}.${id}.${body?.slice(0, -2)}${body?.endsWith("AA") ? "BB" : "AA"}`;
    expect(unseal("session", flipped, { keys, now })).toEqual({ ok: false, error: "tampered" });
    expect(unseal("session", token, { keys, now: now + 61_000 })).toEqual({
      ok: false,
      error: "expired",
    });
  });

  it("refuses malformed values", () => {
    const keys = [key("v1")];
    for (const value of ["", "abc", "v2.v1.AAAA", "v1.v1", "v1.v1.AAAA", "v1..AAAA"]) {
      const result = unseal("session", value, { keys, now });
      expect(result.ok).toBe(false);
    }
  });

  it("refuses a validly sealed text that is not the expected envelope", () => {
    const sealed = key("v1");
    const forge = (plain: string) => {
      const derived = Buffer.from(
        hkdfSync(
          "sha256",
          sealed.key,
          Buffer.from("tenshi-web/seal/v1"),
          Buffer.from("purpose:session"),
          32,
        ),
      );
      const iv = randomBytes(12);
      const cipher = createCipheriv("aes-256-gcm", derived, iv);
      cipher.setAAD(Buffer.from("tenshi-web:v1:session:v1"));
      const body = Buffer.concat([cipher.update(plain), cipher.final()]);
      return `v1.v1.${Buffer.concat([iv, body, cipher.getAuthTag()]).toString("base64url")}`;
    };
    expect(unseal("session", forge("not json"), { keys: [sealed], now })).toEqual({
      ok: false,
      error: "tampered",
    });
    expect(unseal("session", forge('{"x":1}'), { keys: [sealed], now })).toEqual({
      ok: false,
      error: "tampered",
    });
    expect(
      unseal("session", forge(`{"e":${now + 1000},"d":"hi"}`), { keys: [sealed], now }).ok,
    ).toBe(true);
  });

  it("throws when there is no key to seal with", () => {
    expect(() => seal("session", 1, { keys: [], ttlSeconds: 1 })).toThrow(/no sealing key/);
  });

  it("uses the clock when none is given", () => {
    const keys = [key("v1")];
    const token = seal("flow", { z: 1 }, { keys, ttlSeconds: 60 });
    expect(unseal("flow", token, { keys }).ok).toBe(true);
  });
});
