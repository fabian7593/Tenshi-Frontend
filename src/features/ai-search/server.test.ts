import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionContext } from "@/lib/session";
import { makeContext } from "../../../test/helpers";

const mocks = vi.hoisted(() => {
  const now: { context: unknown; session: unknown } = { context: null, session: null };
  return Object.assign(now, {
    sameSite: vi.fn(),
    request: vi.fn(),
    features: vi.fn(),
    calls: vi.fn(),
  });
});

vi.mock("server-only", () => ({}));
vi.mock("@/lib/session/server", () => ({ readSession: () => Promise.resolve(mocks.session) }));
vi.mock("@/features/site/server", () => ({ guardSameSite: mocks.sameSite }));
vi.mock("@/features/auth/server", () => ({
  loadSessionContext: () => Promise.resolve({ ok: true, value: mocks.context }),
  peekContext: () =>
    Promise.resolve(
      mocks.session === null ? null : { session: mocks.session, context: mocks.context },
    ),
}));
vi.mock("@/features/ai/server", () => ({
  getAiFeatures: mocks.features,
  getMyCalls: mocks.calls,
}));
vi.mock("@/features/credits/server", async () => await import("@/features/credits/access"));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));

import { searchSetupAction } from "./actions/setup";
import { handleSearch } from "./server";

const person = (
  keys: readonly string[],
  modules: readonly string[] = ["ai", "rag"],
): SessionContext =>
  makeContext({
    permissions: new Map(keys.map((key) => [key, "all"] as const)),
    modules: new Set(modules),
  });
const ALL = ["ai.create", "ai.get_all", "rag.get_by_id"];

const post = (body: unknown) =>
  new Request("http://localhost/ai/search", { method: "POST", body: JSON.stringify(body) });
const WIRE = {
  query: "shipping",
  mode: "hybrid",
  sources: [
    {
      document_id: 7,
      source: "prices.pdf",
      title: null,
      excerpt: "**Shipping** costs\n₡2,500.",
      from_agency: false,
      matched_by: ["vectors"],
    },
  ],
  conversations: [
    {
      conversation_id: "c-1",
      title: "Delivery",
      message_id: 4,
      role: "assistant",
      excerpt: "By distance.",
      owner: { id: "u-2", name: "Marco Solís" },
      matched_by: ["keywords"],
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.session = { at: "token" };
  mocks.context = person(ALL);
  mocks.sameSite.mockResolvedValue(null);
  mocks.request.mockResolvedValue({ ok: true, value: { data: WIRE } });
  mocks.features.mockResolvedValue({
    ok: true,
    value: { pieces: { chat: "on", search: "on", sources: "on" }, searchMode: "hybrid" },
  });
  mocks.calls.mockResolvedValue({ ok: true, value: [] });
});

describe("the route of the search", () => {
  it("answers only what a row shows, in plain text, and never keeps it", async () => {
    const response = await handleSearch(post({ question: " shipping " }));
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(await response.json()).toEqual({
      sources: [{ id: 7, name: "prices.pdf", text: "Shipping costs ₡2,500." }],
      conversations: [
        { id: "c-1", title: "Delivery", text: "By distance.", sharedBy: "Marco Solís" },
      ],
    });
    expect(mocks.request.mock.calls[0]?.[0]).toMatchObject({
      path: "/ai/search",
      accessToken: "token",
      query: { q: "shipping", limit: 5 },
    });
  });

  it("stops the search of the backend when the browser stops its own", async () => {
    await handleSearch(post({ question: "shipping" }));
    const call = mocks.request.mock.calls[0]?.[0] as { signal?: unknown };
    expect(call.signal).toBeInstanceOf(AbortSignal);
  });

  it("shows no source to who may not open one", async () => {
    mocks.context = person(["ai.get_all"]);
    const body = (await (await handleSearch(post({ question: "shipping" }))).json()) as {
      sources: unknown[];
    };
    expect(body.sources).toEqual([]);
  });

  it("asks nothing for who may not search, without a session or from another site", async () => {
    mocks.context = person(["ai.create"]);
    expect((await handleSearch(post({ question: "shipping" }))).status).toBe(404);
    mocks.context = person(ALL, ["rag"]);
    expect((await handleSearch(post({ question: "shipping" }))).status).toBe(404);
    mocks.session = null;
    expect((await handleSearch(post({ question: "shipping" }))).status).toBe(401);
    mocks.sameSite.mockResolvedValue(new Response(null, { status: 403 }));
    expect((await handleSearch(post({ question: "shipping" }))).status).toBe(403);
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("refuses what is not a question, and passes on only the number of a refusal", async () => {
    for (const body of [null, {}, { question: "  " }, { question: "a".repeat(301) }])
      expect((await handleSearch(post(body))).status).toBe(400);
    mocks.request.mockResolvedValue({
      ok: false,
      error: { kind: "http", status: 429, requestId: "r", data: null, info: "INTERNAL" },
    });
    const response = await handleSearch(post({ question: "shipping" }));
    expect(response.status).toBe(429);
    expect(await response.text()).toBe("");
  });
});

describe("what Ctrl+K may offer", () => {
  it("is what the plan, the role and the wallet allow", async () => {
    expect(await searchSetupAction()).toEqual({
      ask: true,
      search: "on",
      byMeaning: true,
      sources: true,
      cost: "free",
    });
    expect(mocks.calls).not.toHaveBeenCalled();
    mocks.context = person(["ai.create"], ["ai"]);
    expect(await searchSetupAction()).toMatchObject({ ask: true, search: "off", sources: false });
  });

  it("says what a question usually costs when there is a wallet and it is known", async () => {
    mocks.context = person(ALL, ["ai", "rag", "credits"]);
    expect(await searchSetupAction()).toMatchObject({ cost: "paid" });
    mocks.calls.mockResolvedValue({
      ok: true,
      value: [2, 3, 2].map((credits) => ({ purpose: "chat", credits, ok: true })),
    });
    expect(await searchSetupAction()).toMatchObject({ cost: 2 });
    expect(mocks.calls).toHaveBeenLastCalledWith(mocks.session, "1");
  });

  it("is nothing without the AI, without a session, or when the backend does not answer", async () => {
    mocks.context = person(["user.get_all"]);
    expect(await searchSetupAction()).toBeNull();
    mocks.context = person(ALL);
    mocks.features.mockResolvedValue({ ok: false, error: { kind: "network" } });
    expect(await searchSetupAction()).toBeNull();
    mocks.session = null;
    expect(await searchSetupAction()).toBeNull();
  });
});
