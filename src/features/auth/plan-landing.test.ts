import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  cookie: null as { plan: string; price: number | null } | null,
  clear: vi.fn(() => Promise.resolve()),
  save: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session/write", () => ({
  readPlanIntent: () => Promise.resolve(mocks.cookie),
  clearPlanIntent: mocks.clear,
}));
vi.mock("./dal/plan-intent", () => ({ savePlanIntent: mocks.save }));

import { settlePlanIntent } from "./plan-landing";
import type { SessionContext } from "@/lib/session/context";

const session = { at: "token" } as never;
const context = (planIntent: SessionContext["planIntent"]) => ({ planIntent }) as SessionContext;
const SERVER = { plan: "agency", price: 3, name: "Agency" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.cookie = null;
});

describe("the plan chosen: the server against the cookie", () => {
  it("lets the plan just chosen in this browser win over an old one of the server, and updates it", async () => {
    mocks.cookie = { plan: "pro", price: 1 };
    mocks.save.mockResolvedValue({ ok: true, value: true });
    expect(await settlePlanIntent(session, context(SERVER))).toEqual({ plan: "pro", price: 1 });
    expect(mocks.save).toHaveBeenCalledWith(session, { plan: "pro", price: 1 });
    expect(mocks.clear).toHaveBeenCalledTimes(1);
  });

  it("forgets the choice somebody with a plan left days ago, not the one they just made", async () => {
    const left = { ...SERVER, hasPlan: true };
    expect(await settlePlanIntent(session, context(left))).toBeNull();
    expect(await settlePlanIntent(session, context({ ...left, hasPlan: false }))).toEqual({
      plan: "agency",
      price: 3,
    });
    mocks.cookie = { plan: "agency", price: 3 };
    expect(await settlePlanIntent(session, context(left))).toEqual({ plan: "agency", price: 3 });
  });

  it("does not bother the server when the cookie says what it already has", async () => {
    mocks.cookie = { plan: "agency", price: 3 };
    expect(await settlePlanIntent(session, context(SERVER))).toEqual({ plan: "agency", price: 3 });
    expect(mocks.save).not.toHaveBeenCalled();
    expect(mocks.clear).toHaveBeenCalledTimes(1);
  });

  it("falls back to the plan of the server when it refuses the new one", async () => {
    mocks.cookie = { plan: "ghost", price: null };
    mocks.save.mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 400,
        requestId: "r",
        message: null,
        retryAfter: null,
        body: null,
      },
    });
    expect(await settlePlanIntent(session, context(SERVER))).toEqual({ plan: "agency", price: 3 });
    expect(mocks.clear).toHaveBeenCalledTimes(1);
  });

  it("uses the plan of the server on a device that has no cookie", async () => {
    expect(await settlePlanIntent(session, context(SERVER))).toEqual({ plan: "agency", price: 3 });
    expect(mocks.clear).not.toHaveBeenCalled();
  });

  it("hands the cookie to the server when the server has none, and drops it", async () => {
    mocks.cookie = { plan: "pro", price: 1 };
    mocks.save.mockResolvedValue({ ok: true, value: true });
    expect(await settlePlanIntent(session, context(null))).toEqual({ plan: "pro", price: 1 });
    expect(mocks.save).toHaveBeenCalledWith(session, { plan: "pro", price: 1 });
    expect(mocks.clear).toHaveBeenCalledTimes(1);
  });

  it("keeps the cookie as the fallback when the server could not be reached", async () => {
    mocks.cookie = { plan: "pro", price: 1 };
    mocks.save.mockResolvedValue({
      ok: false,
      error: { kind: "network", requestId: "r", message: "x" },
    });
    expect(await settlePlanIntent(session, context(null))).toEqual({ plan: "pro", price: 1 });
    expect(mocks.clear).not.toHaveBeenCalled();
  });

  it("forgets a plan the server refuses (it is gone or not public), and chooses nothing", async () => {
    mocks.cookie = { plan: "ghost", price: null };
    mocks.save.mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 400,
        requestId: "r",
        message: null,
        retryAfter: null,
        body: null,
      },
    });
    expect(await settlePlanIntent(session, context(null))).toBeNull();
    expect(mocks.clear).toHaveBeenCalledTimes(1);
  });

  it("chooses nothing when neither has a plan", async () => {
    expect(await settlePlanIntent(session, context(null))).toBeNull();
  });
});
