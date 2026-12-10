import { describe, expect, it, vi } from "vitest";
import { fakeJwt } from "../../../test/helpers";
import { SESSION_LIMITS, createSessionData, type SessionData } from "./payload";
import { createRenewer, type RefreshFunction, type RefreshOutcome } from "./renew";

let clock = 1_700_000_000_000;
const now = () => clock;
const tokensAt = (n: number) => ({
  accessToken: fakeJwt({ exp: Math.floor(clock / 1000) + 900, sid: "s" }),
  refreshToken: `refresh-${n}`,
});
const expiring = (): SessionData => ({
  ...createSessionData(tokensAt(0), clock),
  atExp: Math.floor(clock / 1000) + 10,
});
const fresh = (): SessionData => createSessionData(tokensAt(0), clock);
const ok = (n: number): RefreshOutcome => ({ kind: "ok", ...tokensAt(n) });

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

describe("createRenewer", () => {
  it("does nothing while the access token has time", async () => {
    const refresh = vi.fn<RefreshFunction>();
    const outcome = await createRenewer({ refresh, now }).ensureFresh(fresh());
    expect(outcome.kind).toBe("valid");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("renews with the refresh token and keeps the new one", async () => {
    const refresh = vi.fn<RefreshFunction>().mockResolvedValue(ok(1));
    const outcome = await createRenewer({ refresh, now }).ensureFresh(expiring(), {
      clientIp: "203.0.113.1",
    });
    expect(outcome.kind).toBe("renewed");
    expect(outcome.kind === "renewed" && outcome.data.rt).toBe("refresh-1");
    expect(refresh).toHaveBeenCalledWith("refresh-0", { clientIp: "203.0.113.1" });
  });

  it("makes one call for concurrent renewals of the same session (single flight)", async () => {
    const gate = deferred<RefreshOutcome>();
    const refresh = vi.fn<RefreshFunction>().mockReturnValue(gate.promise);
    const renewer = createRenewer({ refresh, now });
    const data = expiring();
    const both = Promise.all([renewer.ensureFresh(data), renewer.ensureFresh(data)]);
    gate.resolve(ok(1));
    const [a, b] = await both;
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(a.kind === "renewed" && b.kind === "renewed" && a.data.rt === b.data.rt).toBe(true);
  });

  it("gives the new tokens to a late request that still carries the old refresh token", async () => {
    const refresh = vi.fn<RefreshFunction>().mockResolvedValue(ok(1));
    const renewer = createRenewer({ refresh, now });
    await renewer.ensureFresh(expiring());
    clock += 5000;
    const late = await renewer.ensureFresh(expiring());
    expect(late.kind === "renewed" && late.data.rt).toBe("refresh-1");
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it("forgets the grace entries after the grace time and bounds their number", async () => {
    const refresh = vi.fn<RefreshFunction>().mockImplementation(() => Promise.resolve(ok(1)));
    const renewer = createRenewer({ refresh, now, graceMs: 1000, maxGraceEntries: 1 });
    await renewer.ensureFresh(expiring());
    clock += 2000;
    await renewer.ensureFresh(expiring());
    expect(refresh).toHaveBeenCalledTimes(2);
    const other = { ...expiring(), rt: "another" };
    await renewer.ensureFresh(other);
    const third = { ...expiring(), rt: "third" };
    await renewer.ensureFresh(third);
    expect(refresh).toHaveBeenCalledTimes(4);
  });

  it("ends the session when the backend refuses", async () => {
    const refresh = vi.fn<RefreshFunction>().mockResolvedValue({ kind: "rejected" });
    expect(await createRenewer({ refresh, now }).ensureFresh(expiring())).toEqual({
      kind: "ended",
      reason: "refresh_rejected",
    });
  });

  it.each(["organization_suspended", "organization_closed", "workspace_paused"] as const)(
    "says why the session ended when the backend answers %s",
    async (reason) => {
      const refresh = vi.fn<RefreshFunction>().mockResolvedValue({ kind: "rejected", reason });
      expect(await createRenewer({ refresh, now }).ensureFresh(expiring())).toEqual({
        kind: "ended",
        reason,
      });
    },
  );

  it("keeps the session when the backend does not answer, also when the call throws", async () => {
    const down = createRenewer({ refresh: () => Promise.resolve({ kind: "unavailable" }), now });
    expect((await down.ensureFresh(expiring())).kind).toBe("unavailable");
    const throwing = createRenewer({ refresh: () => Promise.reject(new Error("x")), now });
    expect((await throwing.ensureFresh(expiring())).kind).toBe("unavailable");
  });

  it("ends the session at the caps without calling the backend", async () => {
    const refresh = vi.fn<RefreshFunction>();
    const renewer = createRenewer({ refresh, now });
    const idle = { ...fresh(), seen: clock - SESSION_LIMITS.idleSeconds * 1000 };
    expect(await renewer.ensureFresh(idle)).toEqual({ kind: "ended", reason: "expired_idle" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("uses Date.now when no clock is given", async () => {
    const refresh = vi.fn<RefreshFunction>();
    const data = createSessionData(
      { accessToken: fakeJwt({ exp: Math.floor(Date.now() / 1000) + 900 }), refreshToken: "r" },
      Date.now(),
    );
    expect((await createRenewer({ refresh }).ensureFresh(data)).kind).toBe("valid");
  });
});
