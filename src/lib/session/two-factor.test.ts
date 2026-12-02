import { describe, expect, it } from "vitest";
import { key } from "../../../test/helpers";
import { CHALLENGE_TTL_SECONDS, openChallenge, sealChallenge } from "./two-factor";
import { seal } from "./seal";

const now = 1_700_000_000_000;
const keys = [key("v1")];

describe("two-factor challenge", () => {
  it("round-trips and lives five minutes", () => {
    const sealed = sealChallenge({ challenge: "abc", returnTo: "/app" }, keys, now);
    expect(openChallenge(sealed, keys, now + 1000)).toEqual({
      ok: true,
      value: { challenge: "abc", returnTo: "/app" },
    });
    expect(openChallenge(sealed, keys, now + CHALLENGE_TTL_SECONDS * 1000 + 1)).toEqual({
      ok: false,
      error: "expired",
    });
  });

  it("does not open as a session and rejects a wrong shape", () => {
    const sealed = sealChallenge({ challenge: "abc", returnTo: null }, keys, now);
    expect(openChallenge("junk", keys, now).ok).toBe(false);
    const wrong = seal("two-factor", { nope: 1 }, { keys, ttlSeconds: 60, now });
    expect(openChallenge(wrong, keys, now)).toEqual({ ok: false, error: "invalid" });
    const session = seal(
      "session",
      { challenge: "abc", returnTo: null },
      { keys, ttlSeconds: 60, now },
    );
    expect(openChallenge(session, keys, now).ok).toBe(false);
    expect(sealed).toBeTruthy();
  });
});
