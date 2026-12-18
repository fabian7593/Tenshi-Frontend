import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));

import { getPrompt, listPrompts, promptRefusal, renderVersion, saveVersion } from "./prompts";
import { getResults } from "./results";
import { getSearch, rebuildSearch } from "./search";

interface Asked {
  path: string;
  method?: string;
  query?: Record<string, unknown>;
  body?: unknown;
  schema?: { parse: (value: unknown) => unknown };
}
const status = { id: 1, message: "ok", http_code: 200 };
const session = { at: "token" } as never;
const http = (code: number) => ({
  kind: "http" as const,
  status: code,
  requestId: "r",
  message: null,
  retryAfter: null,
  body: { status, data: null, info: "INTERNAL" },
});
/** Answers each question with [reply], read with the schema the data layer asked for. */
function backend(reply: (asked: Asked) => Record<string, unknown> | number) {
  mocks.request.mockImplementation((asked: Asked) => {
    const answer = reply(asked);
    if (typeof answer === "number") return Promise.resolve({ ok: false, error: http(answer) });
    const value = { status, ...answer };
    return Promise.resolve({ ok: true, value: asked.schema?.parse(value) ?? value });
  });
}
const row = (key: string, over: Record<string, unknown> = {}) => ({
  id: 1,
  key,
  description: "For developers",
  active_version: 4,
  previous_version: null,
  experiment: null,
  created_date: "2026-12-01T10:00:00.000Z",
  updated_date: null,
  ...over,
});

beforeEach(() => {
  mocks.request.mockReset();
});

describe("the prompts of the backend", () => {
  it("reads every page of the list", async () => {
    backend(({ query }) => ({
      data: query?.page === 1 ? [row("a"), row("b")] : [row("c")],
      pagination: { page: query?.page, size: 2, total: 3, total_pages: 2 },
    }));
    const list = await listPrompts(session);
    expect(list.ok && list.value.map((item) => item.key)).toEqual(["a", "b", "c"]);
  });

  it("reads a test by percent and one with a switch of the code", async () => {
    const test = (experiment: unknown) => {
      backend(() => ({ data: { ...row("a", { experiment }), versions: [] } }));
      return getPrompt(session, "a").then((prompt) => prompt.ok && prompt.value.test);
    };
    expect(await test({ version: 5, percent: 20, flag: null })).toEqual({
      version: 5,
      percent: 20,
    });
    expect(await test({ version: 5, percent: 0, flag: "new-chat" })).toEqual({
      version: 5,
      percent: null,
    });
  });

  it("reads a version: where it comes from, its blanks and its last date", async () => {
    backend(() => ({
      data: {
        ...row("a"),
        versions: [
          {
            id: 9,
            version: 4,
            status: "published",
            source: "seed",
            template: "Hi {{name}}",
            variables: [{ name: "name", raw: false }],
            model: null,
            temperature: 0.2,
            output_schema: { type: "object" },
            notes: "For developers",
            created_date: "2026-12-01T10:00:00.000Z",
            updated_date: null,
            published_date: "2026-12-02T10:00:00.000Z",
            created_by_name: null,
            published_by_name: "Sofía Núñez",
          },
        ],
      },
    }));
    const prompt = await getPrompt(session, "a");
    expect(prompt.ok && prompt.value.versions[0]).toEqual({
      version: 4,
      state: "published",
      fromApp: true,
      text: "Hi {{name}}",
      blanks: ["name"],
      model: null,
      temperature: 0.2,
      shape: '{"type":"object"}',
      notes: "For developers",
      at: "2026-12-02T10:00:00.000Z",
      writtenBy: null,
      publishedBy: "Sofía Núñez",
    });
  });

  it("writes a new version or the same draft, and asks for the text of one", async () => {
    backend(({ path }) => ({
      data: path.endsWith("/render") ? { text: "Hi Ana" } : { version: 7 },
    }));
    const body = { template: "Hi", temperature: null, notes: "" };
    expect(await saveVersion(session, "support.reply", null, body)).toMatchObject({ value: 7 });
    expect(mocks.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: "POST", path: "/prompts/support.reply/versions", body }),
    );
    await saveVersion(session, "support.reply", 7, body);
    expect(mocks.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: "PUT", path: "/prompts/support.reply/versions/7" }),
    );
    expect(await renderVersion(session, "a", 7, { name: "Ana" })).toMatchObject({
      value: "Hi Ana",
    });
  });

  it("tells a clash from a text that is not taken, without the words for developers", () => {
    expect(promptRefusal(http(409))).toMatchObject({ reason: "prompt_conflict" });
    expect(promptRefusal(http(400))).toMatchObject({ reason: "prompt_invalid" });
    expect(promptRefusal(http(404)).kind).toBe("notFound");
    expect(promptRefusal(http(403)).kind).toBe("forbidden");
    expect(JSON.stringify(promptRefusal(http(409)))).not.toContain("INTERNAL");
  });
});

describe("the numbers of the versions", () => {
  const usage = { rows: [{ key: "a@4", calls: 10, errors: 0, credits: 31, average_ms: 1840 }] };

  it("shows them without the votes when that piece of the AI is off", async () => {
    backend(({ path }) => (path === "/ai/usage/summary" ? { data: usage } : 404));
    expect(await getResults(session, "a", new Date("2026-12-16T10:00:00.000Z"))).toEqual([
      { version: 4, answers: 10, votes: 0, usefulPercent: null, creditsEach: 3.1, averageMs: 1840 },
    ]);
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/ai/usage/summary",
        query: { scope: "platform", group_by: "prompt", from: "2026-11-17", to: "2026-12-16" },
      }),
    );
  });

  it("says nothing when the use cannot be read", async () => {
    backend(() => 403);
    expect(await getResults(session, "a", new Date())).toBeNull();
  });
});

describe("the index of the search", () => {
  const data = {
    provider: "local",
    model: "local:x/MiniLM",
    warning: "for developers",
    vectors: 5,
    reindex: null,
  };
  it("was never built, is being built, or stopped halfway", async () => {
    backend(() => ({ data }));
    expect(await getSearch(session)).toMatchObject({
      value: { engine: "local", state: "never", total: 0, done: 0, vectors: 5 },
    });
    backend(() => ({ data: { ...data, reindex: { status: "indexing", total: 9, done: 5 } } }));
    expect(await getSearch(session)).toMatchObject({ value: { state: "rebuilding", done: 5 } });
    backend(() => ({ data: { ...data, reindex: { status: "failed", total: 9, done: 5 } } }));
    expect(await getSearch(session)).toMatchObject({ value: { state: "failed", total: 9 } });
  });

  it("is not an error when somebody had started it already", async () => {
    backend(() => 409);
    expect(await rebuildSearch(session)).toEqual({ ok: true, value: false });
    backend(() => 503);
    expect((await rebuildSearch(session)).ok).toBe(false);
  });
});
