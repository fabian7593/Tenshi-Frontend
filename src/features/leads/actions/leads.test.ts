import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  permissions: [] as string[],
  send: vi.fn(),
  change: vi.fn(),
  remove: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("next-intl/server", () => ({ getLocale: () => Promise.resolve("es") }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks }),
  visitorIp: () => Promise.resolve("203.0.113.7"),
}));
vi.mock("@/lib/session", () => ({
  can: (context: { permissions: string[] }, key: string) => context.permissions.includes(key),
}));
vi.mock("../dal/leads", () => ({
  sendLead: mocks.send,
  changeLead: mocks.change,
  removeLead: mocks.remove,
}));
const { sendLeadAction } = await import("./send");
const { changeLeadAction, removeLeadAction } = await import("./manage");

const http = (status: number, data: unknown = null) => ({
  ok: false,
  error: { kind: "http", status, body: { info: "DEVELOPER-ONLY-TEXT", data } },
});
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const demo = { kind: "demo", email: "maria@bakery.example", name: "Maria", website: "" };

beforeEach(() => {
  mocks.permissions = ["lead.update", "lead.delete"];
  mocks.send.mockResolvedValue({ ok: true, value: null });
  mocks.change.mockResolvedValue({ ok: true, value: null });
  mocks.remove.mockResolvedValue({ ok: true, value: null });
});

describe("the form of the landing", () => {
  it("sends what was typed, the language of the page and who asks, for the limit of the backend", async () => {
    const state = await sendLeadAction({}, form(demo));
    expect(state).toEqual({ done: true, values: { email: demo.email } });
    expect(mocks.send).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "demo", email: demo.email, name: "Maria" }),
      "es",
      "203.0.113.7",
    );
  });

  it("hands the hidden field over: the backend is the one that ignores robots", async () => {
    await sendLeadAction({}, form({ ...demo, website: "http://spam.example" }));
    expect(mocks.send.mock.calls[0]?.[0]).toMatchObject({ website: "http://spam.example" });
  });

  it("tells each wrong field and keeps what was typed", async () => {
    const state = await sendLeadAction({}, form({ kind: "demo", email: "maria", name: "" }));
    expect(state.fields).toMatchObject({ email: "invalidEmail", name: "required" });
    expect(state.values).toMatchObject({ email: "maria" });
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("asks the waiting list only for an email", async () => {
    const state = await sendLeadAction({}, form({ kind: "waitlist", email: demo.email }));
    expect(state.done).toBe(true);
  });

  it("refuses a kind that no page of ours has", async () => {
    const state = await sendLeadAction({}, form({ ...demo, kind: "admin" }));
    expect(state.error).toBe("refused");
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("tells apart too many attempts, no answer and a refused field, never with the text of the backend", async () => {
    mocks.send.mockResolvedValueOnce(http(429));
    expect((await sendLeadAction({}, form(demo))).error).toBe("tooManyRequests");
    mocks.send.mockResolvedValueOnce(http(503));
    expect((await sendLeadAction({}, form(demo))).error).toBe("unavailable");
    mocks.send.mockResolvedValueOnce(
      http(400, { errors: [{ field: "email", code: "format", params: {} }] }),
    );
    const state = await sendLeadAction({}, form(demo));
    expect(state.fields).toEqual({ email: "invalidEmail" });
    expect(JSON.stringify(state)).not.toContain("DEVELOPER");
  });
});

describe("the contacts of the platform", () => {
  it("change and go only with their permission", async () => {
    mocks.permissions = [];
    await expect(changeLeadAction({ id: "1", status: "won", notes: "" })).resolves.toMatchObject({
      ok: false,
      backend: { kind: "forbidden" },
    });
    await expect(removeLeadAction("1")).resolves.toMatchObject({ backend: { kind: "forbidden" } });
    expect(mocks.change).not.toHaveBeenCalled();
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it("save the status and the notes, and the list is read again", async () => {
    const change = { id: "1", status: "contacted", notes: "Call on Thursday" };
    await expect(changeLeadAction(change)).resolves.toEqual({ ok: true });
    expect(mocks.change).toHaveBeenCalledWith({ at: "token" }, change);
    expect(mocks.revalidate).toHaveBeenCalledWith("/platform/leads");
    await expect(removeLeadAction("1")).resolves.toEqual({ ok: true });
  });

  it("refuse what no screen sends, and tell when the contact is gone", async () => {
    await expect(changeLeadAction({ id: "1", status: "vip", notes: "" })).resolves.toMatchObject({
      backend: { kind: "refused" },
    });
    await expect(removeLeadAction({ id: 1 })).resolves.toMatchObject({
      backend: { kind: "refused" },
    });
    mocks.remove.mockResolvedValueOnce(http(404));
    mocks.change.mockResolvedValueOnce(http(404));
    await expect(removeLeadAction("9")).resolves.toMatchObject({ ok: false });
    await expect(changeLeadAction({ id: "9", status: "won", notes: "" })).resolves.toMatchObject({
      ok: false,
    });
  });
});
