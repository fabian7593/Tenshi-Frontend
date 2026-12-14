import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { buildUrl, createTenshiClient } from "./client";
import { envelope, messageOf } from "./envelope";

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), { headers: { "content-type": "application/json" }, ...init });

function setup(
  handler: (url: URL, init: RequestInit) => Promise<Response> | Response,
  extra: Partial<Parameters<typeof createTenshiClient>[0]> = {},
) {
  const calls: { url: URL; init: RequestInit }[] = [];
  const fetchMock = vi.fn(async (input: URL, init: RequestInit) => {
    calls.push({ url: input, init });
    return handler(input, init);
  });
  const client = createTenshiClient({
    baseUrl: "http://backend.internal:3000/api/",
    apiKey: "key-123",
    timeoutMs: 1000,
    generateRequestId: () => "generated-request-id",
    fetch: fetchMock as unknown as typeof fetch,
    ...extra,
  });
  return { client, calls };
}

describe("the hook of refused calls", () => {
  it("is told of every http refusal before the caller gets it, and never breaks the answer", async () => {
    const seen: number[] = [];
    const told = setup(() => json({ data: null }, { status: 402 }), {
      onHttpError: (error) => {
        seen.push(error.status);
      },
    });
    const refused = await told.client.request({ path: "/a" });
    expect(seen).toEqual([402]);
    expect(!refused.ok && refused.error.kind === "http" && refused.error.status).toBe(402);

    const broken = setup(() => json({ data: null }, { status: 402 }), {
      onHttpError: () => {
        throw new Error("the hook failed");
      },
    });
    const still = await broken.client.request({ path: "/a" });
    expect(!still.ok && still.error.kind === "http" && still.error.status).toBe(402);

    const fine = setup(() => json({ data: 1 }), {
      onHttpError: () => {
        seen.push(0);
      },
    });
    await fine.client.request({ path: "/a" });
    expect(seen).toEqual([402]);
  });
});

describe("a resumable upload", () => {
  it("sends the extra headers and the raw bytes, and answers the headers when there is no body", async () => {
    const { client, calls } = setup(
      () =>
        new Response(null, { status: 201, headers: { location: "/uploads/files/abc123abc123" } }),
    );
    const created = await client.request({
      method: "POST",
      path: "/uploads/files",
      headersOnly: true,
      headers: { "tus-resumable": "1.0.0", "upload-length": "4" },
    });
    expect(created).toEqual({
      ok: true,
      value: { status: 201, location: "/uploads/files/abc123abc123", offset: null },
    });
    expect(calls[0]?.init.method).toBe("POST");
    expect(new Headers(calls[0]?.init.headers).get("tus-resumable")).toBe("1.0.0");
    const sent = await client.request({
      method: "PATCH",
      path: "/uploads/files/abc123abc123",
      headersOnly: true,
      rawBody: new Uint8Array([1, 2, 3, 4]),
      headers: { "content-type": "application/offset+octet-stream", "upload-offset": "0" },
    });
    expect(sent.ok).toBe(true);
    const init = calls[1]?.init;
    expect(init?.body).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(new Headers(init?.headers).get("content-type")).toBe("application/offset+octet-stream");
  });

  it("never lets a caller replace the key, the token or the request id", async () => {
    const { client, calls } = setup(() => json({ data: null }));
    await client.request({
      path: "/a",
      accessToken: "token-1",
      headers: { "x-api-key": "evil", Authorization: "Bearer evil", "x-request-id": "evil" },
    });
    const headers = new Headers(calls[0]?.init.headers);
    expect(headers.get("x-api-key")).toBe("key-123");
    expect(headers.get("authorization")).toBe("Bearer token-1");
    expect(headers.get("x-request-id")).toBe("generated-request-id");
  });

  it("still reads the answer of a refusal as always", async () => {
    const { client } = setup(() => json({ data: { reason: "uploads_off" } }, { status: 404 }));
    const result = await client.request({
      method: "POST",
      path: "/uploads/files",
      headersOnly: true,
    });
    expect(!result.ok && result.error.kind === "http" && result.error.status).toBe(404);
  });
});

describe("a live answer (stream)", () => {
  const sse = (chunks: string[], delayMs = 0) =>
    new ReadableStream<Uint8Array>({
      async start(controller) {
        for (const chunk of chunks) {
          if (delayMs > 0) await new Promise((resolve) => setTimeout(resolve, delayMs));
          controller.enqueue(new TextEncoder().encode(chunk));
        }
        controller.close();
      },
    });

  it("hands the body over unread, and the deadline never cuts it after the headers", async () => {
    const { client } = setup(
      () =>
        new Response(sse(["event: delta\ndata: {}\n\n", "event: done\ndata: {}\n\n"], 30), {
          headers: { "content-type": "text/event-stream" },
        }),
      { timeoutMs: 20 },
    );
    const result = await client.request({ method: "POST", path: "/ai/chat", stream: true });
    if (!result.ok) throw new Error("expected a live answer");
    const { body, contentType } = result.value as {
      body: ReadableStream<Uint8Array>;
      contentType: string;
    };
    expect(contentType).toBe("text/event-stream");
    const text = await new Response(body).text();
    expect(text).toContain("event: done");
  });

  it("reads a refusal as always, so the hook of refused calls hears it", async () => {
    const onHttpError = vi.fn();
    const { client } = setup(() => json({ data: { reason: "credit_cap" } }, { status: 402 }), {
      onHttpError,
    });
    const result = await client.request({ method: "POST", path: "/ai/chat", stream: true });
    expect(!result.ok && result.error.kind === "http" && result.error.status).toBe(402);
    expect(onHttpError).toHaveBeenCalledTimes(1);
  });

  it("still answers a timeout when the headers never come", async () => {
    const { client } = setup(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
      { timeoutMs: 20 },
    );
    const result = await client.request({ method: "POST", path: "/ai/chat", stream: true });
    expect(!result.ok && result.error.kind).toBe("timeout");
  });
});

describe("manual redirects", () => {
  it("hands the Location over instead of failing, only for http(s) addresses", async () => {
    const redirect = (location: string | null) => () =>
      new Response(null, {
        status: 302,
        headers: location === null ? {} : { location },
      });
    const good = setup(redirect("https://accounts.example.com/authorize?x=1"));
    const result = await good.client.request({
      path: "/auth/oauth/google/start",
      redirect: "manual",
    });
    expect(result).toEqual({
      ok: true,
      value: { redirect: "https://accounts.example.com/authorize?x=1" },
    });
    expect(good.calls[0]?.init.redirect).toBe("manual");
    for (const location of [null, "javascript:alert(1)", "/relative"]) {
      const bad = setup(redirect(location));
      const failed = await bad.client.request({ path: "/a", redirect: "manual" });
      expect(!failed.ok && failed.error.kind).toBe("invalid_response");
    }
  });
});

describe("request", () => {
  it("sends the key, the bearer token, the request id and the visitor IP, and refuses redirects", async () => {
    const { client, calls } = setup(() =>
      json({ status: { id: 1, message: "ok", http_code: 200 }, data: { a: 1 } }),
    );
    const result = await client.request({
      method: "POST",
      path: "/auth/login",
      body: { x: 1 },
      accessToken: "tok",
      clientIp: "203.0.113.9",
      query: { page: 2, q: undefined },
    });
    expect(result.ok).toBe(true);
    const call = calls[0];
    const headers = new Headers(call?.init.headers);
    expect(call?.url.toString()).toBe("http://backend.internal:3000/api/auth/login?page=2");
    expect(headers.get("x-api-key")).toBe("key-123");
    expect(headers.get("authorization")).toBe("Bearer tok");
    expect(headers.get("x-request-id")).toBe("generated-request-id");
    expect(headers.get("x-forwarded-for")).toBe("203.0.113.9");
    expect(headers.get("content-type")).toBe("application/json");
    expect(call?.init.redirect).toBe("error");
    expect(call?.init.cache).toBe("no-store");
    expect(call?.init.body).toBe('{"x":1}');
  });

  it("keeps a valid request id and replaces an invalid one; ignores a bad IP", async () => {
    const { client, calls } = setup(() => json({}));
    await client.request({ path: "/a", requestId: "caller-request-1", clientIp: "not an ip" });
    await client.request({ path: "/a", requestId: "bad id!" });
    expect(new Headers(calls[0]?.init.headers).get("x-request-id")).toBe("caller-request-1");
    expect(new Headers(calls[0]?.init.headers).has("x-forwarded-for")).toBe(false);
    expect(new Headers(calls[1]?.init.headers).get("x-request-id")).toBe("generated-request-id");
  });

  it("validates with the schema and reports an invalid answer", async () => {
    const schema = envelope(z.object({ n: z.number() }));
    const good = await setup(() =>
      json({ status: { id: 1, message: "ok", http_code: 200 }, data: { n: 5 } }),
    ).client.request({ path: "/a", schema });
    expect(good.ok && good.value.data.n).toBe(5);
    const bad = await setup(() =>
      json({ status: { id: 1, message: "ok", http_code: 200 }, data: { n: "x" } }),
    ).client.request({ path: "/a", schema });
    expect(!bad.ok && bad.error.kind).toBe("invalid_response");
    expect(!bad.ok && bad.error.kind === "invalid_response" && bad.error.message).toContain(
      "data.n",
    );
  });

  it("returns http errors with status, backend message and Retry-After", async () => {
    const { client } = setup(() =>
      json(
        { status: { id: 9, message: "Too many", http_code: 429 }, data: null },
        { status: 429, headers: { "retry-after": "7" } },
      ),
    );
    const result = await client.request({ path: "/a" });
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "http", status: 429, message: "Too many", retryAfter: 7 },
    });
  });

  it("handles an http error whose body is not JSON, and a bad Retry-After", async () => {
    const { client } = setup(
      () => new Response("<html>", { status: 502, headers: { "retry-after": "soon" } }),
    );
    const result = await client.request({ path: "/a" });
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "http", status: 502, message: null, retryAfter: null, body: null },
    });
  });

  it("answers invalid_response for a non-JSON success and for an empty body", async () => {
    const text = await setup(() => new Response("hello")).client.request({ path: "/a" });
    expect(text).toMatchObject({ ok: false, error: { kind: "invalid_response" } });
    const empty = await setup(() => new Response(null, { status: 200 })).client.request({
      path: "/a",
    });
    expect(empty).toMatchObject({ ok: false, error: { kind: "invalid_response" } });
  });

  it("limits the size of the answer, by header and by reading", async () => {
    const declared = await setup(
      () => new Response("{}", { headers: { "content-length": "999999" } }),
      { maxResponseBytes: 100 },
    ).client.request({ path: "/a" });
    expect(declared).toMatchObject({
      ok: false,
      error: { kind: "invalid_response", message: "the answer is too big" },
    });
    const streamed = await setup(() => new Response(JSON.stringify({ big: "x".repeat(500) })), {
      maxResponseBytes: 100,
    }).client.request({ path: "/a" });
    expect(streamed).toMatchObject({
      ok: false,
      error: { kind: "invalid_response", message: "the answer is too big" },
    });
  });

  it("maps a network failure and never leaks the message", async () => {
    const { client } = setup(() => {
      throw new TypeError("connect ECONNREFUSED secret-host");
    });
    const result = await client.request({ path: "/a" });
    expect(result).toMatchObject({ ok: false, error: { kind: "network", message: "TypeError" } });
  });

  it("maps a non-Error failure to a generic network error", async () => {
    const { client } = setup(() => {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw "boom";
    });
    expect(await client.request({ path: "/a" })).toMatchObject({
      ok: false,
      error: { kind: "network", message: "network error" },
    });
  });

  it("maps the deadline to a timeout", async () => {
    const { client } = setup(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
        }),
    );
    const result = await client.request({ path: "/a", timeoutMs: 20 });
    expect(result).toMatchObject({ ok: false, error: { kind: "timeout", timeoutMs: 20 } });
  });

  it("maps a caller abort to a network error (not a timeout)", async () => {
    const controller = new AbortController();
    const { client } = setup(
      (_url, init) =>
        new Promise<Response>((_resolve, reject) => {
          init.signal?.addEventListener("abort", () => {
            reject(new DOMException("aborted", "AbortError"));
          });
          controller.abort();
        }),
    );
    expect(await client.request({ path: "/a", signal: controller.signal })).toMatchObject({
      ok: false,
      error: { kind: "network" },
    });
  });

  it("maps a failure while reading the body", async () => {
    const stream = new ReadableStream({
      pull() {
        throw new Error("broken");
      },
    });
    const result = await setup(() => new Response(stream)).client.request({ path: "/a" });
    expect(result).toMatchObject({
      ok: false,
      error: { kind: "network", message: "the answer could not be read" },
    });
  });

  it("maps a timeout while reading the body", async () => {
    const stream = new ReadableStream({
      start(controller) {
        controller.enqueue(new TextEncoder().encode("{"));
      },
      pull: () =>
        new Promise((_resolve, reject) =>
          setTimeout(() => {
            reject(new Error("late"));
          }, 60),
        ),
    });
    const result = await setup(() => new Response(stream)).client.request({
      path: "/a",
      timeoutMs: 20,
    });
    expect(result).toMatchObject({ ok: false, error: { kind: "timeout" } });
  });

  it("refuses paths that could leave the backend", async () => {
    const { client, calls } = setup(() => json({}));
    for (const path of [
      "//evil.example.com/a",
      "http://evil.example.com",
      "/a/../b",
      "/a\\b",
      "/a\nb",
      "a",
    ]) {
      expect(await client.request({ path })).toMatchObject({
        ok: false,
        error: { kind: "invalid_response" },
      });
    }
    expect(calls).toHaveLength(0);
  });

  it("works with the real fetch when none is injected", async () => {
    const original = globalThis.fetch;
    globalThis.fetch = vi.fn(() => Promise.resolve(json({ ok: 1 })));
    try {
      const client = createTenshiClient({
        baseUrl: "http://backend.internal",
        apiKey: "k",
        timeoutMs: 1000,
      });
      expect((await client.request({ path: "/x" })).ok).toBe(true);
    } finally {
      globalThis.fetch = original;
    }
  });
});

describe("buildUrl and messageOf", () => {
  it("joins the base path and sets the query", () => {
    expect(buildUrl("http://b:1", "/x", { a: true, b: undefined })?.toString()).toBe(
      "http://b:1/x?a=true",
    );
    expect(buildUrl("http://b:1/v1", "/x", undefined)?.pathname).toBe("/v1/x");
  });

  it("reads the message of an envelope", () => {
    expect(messageOf({ status: { message: "hi" } })).toBe("hi");
    expect(messageOf({ nope: 1 })).toBeNull();
  });
});

describe("list envelope", () => {
  it("reads the rows and the pagination, which may be missing", async () => {
    const { listEnvelope } = await import("./envelope");
    const schema = listEnvelope(z.object({ id: z.number() }));
    const status = { id: 1, message: "ok", http_code: 200 };
    const full = schema.parse({
      status,
      data: [{ id: 1 }],
      pagination: { total: 9, page: 1, size: 5, total_pages: 2 },
    });
    expect(full.pagination?.total).toBe(9);
    expect(schema.parse({ status, data: [] }).pagination).toBeUndefined();
  });
});
