import { beforeEach, describe, expect, it, vi } from "vitest";
import { signTicket } from "../ticket";

const sessionKeys = [{ id: "k1", key: Buffer.alloc(32, 7) }];
const { dal } = vi.hoisted(() => ({
  dal: { askChat: vi.fn(), getHistory: vi.fn(), leaveEmail: vi.fn() },
}));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve(new Headers({ "x-forwarded-for": "198.51.100.4" })),
}));
vi.mock("@/lib/config/server", () => ({
  getConfig: () => ({ sessionKeys, trustedProxyHops: 1 }),
}));
vi.mock("../dal/visitor", () => dal);

const actions = await import("./visitor");

const KEY = "cc_Q2hhdEZvckN1c3RvbWVyc0V4YW1wbGUx";
const SESSION = "s".repeat(43);
const ticket = signTicket({ key: KEY, origin: "https://shop.example.com" }, sessionKeys);
const refused = (status: number, data: unknown = null) => ({
  ok: false,
  error: {
    kind: "http",
    status,
    requestId: "r",
    message: null,
    retryAfter: null,
    body: { status: { id: status, message: "x", http_code: status }, data },
  },
});

beforeEach(() => {
  dal.askChat.mockReset();
  dal.getHistory.mockReset();
  dal.leaveEmail.mockReset();
});

describe("the questions of a visitor", () => {
  it("asks with the chat and the website of the signed ticket, and the IP of the visitor", async () => {
    const reply = {
      session: SESSION,
      kind: "answer",
      answer: "Yes",
      offerEmail: false,
      emailLeft: false,
    };
    dal.askChat.mockResolvedValue({ ok: true, value: reply });
    const answer = await actions.visitorAskAction(ticket, null, "  Gluten?  ", "es");
    expect(answer).toEqual({ ok: true, value: reply });
    expect(dal.askChat).toHaveBeenCalledWith(
      { key: KEY, origin: "https://shop.example.com", clientIp: "198.51.100.4" },
      { session: null, message: "Gluten?", language: "es" },
    );
  });

  it("is closed without a valid ticket, and never asks the backend", async () => {
    expect(await actions.visitorAskAction("forged.ticket.value", null, "Hi", "en")).toEqual({
      ok: false,
      problem: "closed",
    });
    expect(await actions.visitorHistoryAction(null, SESSION)).toEqual({
      ok: false,
      problem: "closed",
    });
    expect(await actions.visitorEmailAction(undefined, SESSION, "a@example.com")).toEqual({
      ok: false,
      problem: "closed",
    });
    expect(dal.askChat).not.toHaveBeenCalled();
  });

  it("refuses a message that is too long before asking", async () => {
    expect(await actions.visitorAskAction(ticket, null, "x".repeat(4001), "en")).toEqual({
      ok: false,
      problem: "tooLong",
    });
    expect(dal.askChat).not.toHaveBeenCalled();
  });

  it("says what a refusal means for the visitor, with nothing technical", async () => {
    const cases: [ReturnType<typeof refused>, string][] = [
      [refused(429), "tooMany"],
      [refused(403, { reason: "origin_not_allowed" }), "closed"],
      [refused(404), "closed"],
      [
        refused(400, { errors: [{ field: "message", code: "too_long", params: { max: 500 } }] }),
        "tooLong",
      ],
      [refused(503), "unavailable"],
    ];
    for (const [result, problem] of cases) {
      dal.askChat.mockResolvedValueOnce(result);
      expect(await actions.visitorAskAction(ticket, SESSION, "Hi", "en")).toEqual({
        ok: false,
        problem,
      });
    }
  });

  it("starts with nothing when the browser keeps no conversation", async () => {
    expect(await actions.visitorHistoryAction(ticket, "not-a-session")).toEqual({
      ok: true,
      value: { turns: [], emailLeft: false },
    });
    expect(dal.getHistory).not.toHaveBeenCalled();
  });

  it("leaves a valid email, only after a question", async () => {
    dal.leaveEmail.mockResolvedValue({ ok: true, value: null });
    expect(await actions.visitorEmailAction(ticket, SESSION, " visitor@example.com ")).toEqual({
      ok: true,
      value: null,
    });
    expect(dal.leaveEmail).toHaveBeenCalledWith(expect.objectContaining({ key: KEY }), {
      session: SESSION,
      email: "visitor@example.com",
    });
    expect(await actions.visitorEmailAction(ticket, SESSION, "nope")).toEqual({
      ok: false,
      problem: "invalidEmail",
    });
    expect(await actions.visitorEmailAction(ticket, null, "a@example.com")).toEqual({
      ok: false,
      problem: "noConversation",
    });
    dal.leaveEmail.mockResolvedValueOnce(refused(404, { reason: "no_conversation" }));
    expect(await actions.visitorEmailAction(ticket, SESSION, "a@example.com")).toEqual({
      ok: false,
      problem: "noConversation",
    });
  });
});
