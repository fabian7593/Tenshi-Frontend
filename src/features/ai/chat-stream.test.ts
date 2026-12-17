import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): { permissions: string[]; modules: string[] } => ({
    permissions: [],
    modules: [],
  }))(),
  request: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
vi.mock("@/lib/session", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  can: (context: { permissions: string[] }, key: string) => context.permissions.includes(key),
  hasModule: (context: { modules: string[] }, key: string) => context.modules.includes(key),
}));

import { handleChatStream } from "./chat-stream";

const post = (body: unknown) =>
  new Request("http://localhost/ai/chat/stream", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const question = { regenerate: false, message: "Hi", conversationId: null, tier: "standard" };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { permissions: ["ai.create"], modules: ["ai"] };
});

describe("the route of the live answer", () => {
  it("passes the answer of the backend on as it comes, without the token", async () => {
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(new TextEncoder().encode('event: delta\ndata: {"text":"Hi"}\n\n'));
        controller.close();
      },
    });
    mocks.request.mockResolvedValue({
      ok: true,
      value: { body, contentType: "text/event-stream" },
    });
    const response = await handleChatStream(post(question));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("text/event-stream");
    expect(response.headers.get("cache-control")).toContain("no-transform");
    expect(await response.text()).toContain('"text":"Hi"');
    const call = mocks.request.mock.calls[0]?.[0] as Record<string, unknown>;
    expect(call).toMatchObject({
      method: "POST",
      path: "/ai/chat",
      stream: true,
      body: { message: "Hi", stream: true, tier: "standard" },
    });
  });

  it("asks again the last question of a conversation", async () => {
    mocks.request.mockResolvedValue({
      ok: true,
      value: { body: new ReadableStream(), contentType: "" },
    });
    await handleChatStream(post({ regenerate: true, conversationId: "c-1", tier: "advanced" }));
    expect(mocks.request.mock.calls[0]?.[0]).toMatchObject({
      path: "/ai/conversations/c-1/regenerate",
      body: { stream: true, tier: "advanced" },
    });
  });

  it("answers the refusal of the backend as JSON with its status", async () => {
    mocks.request.mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 402,
        body: { data: { reason: "credit_cap", cap: "person", limit: 100, used: 100 } },
      },
    });
    const response = await handleChatStream(post(question));
    expect(response.status).toBe(402);
    expect(await response.json()).toMatchObject({
      view: { kind: "refused", reason: "credit_cap" },
    });
  });

  it("3.1.27: a new conversation goes with the id of the screen, and a question being answered says where", async () => {
    mocks.request.mockResolvedValue({
      ok: false,
      error: {
        kind: "http",
        status: 409,
        body: { data: { reason: "same_question", conversation_id: "c-9" } },
      },
    });
    const newConversationId = "0b8c6f0e-5a53-4d43-9c8a-0a3a7a3f1a11";
    const response = await handleChatStream(post({ ...question, newConversationId }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      view: { kind: "refused", reason: "same_question" },
      conversationId: "c-9",
    });
    const call = mocks.request.mock.calls[0]?.[0] as { body: Record<string, unknown> };
    expect(call.body).toMatchObject({ message: "Hi", new_conversation_id: newConversationId });
    expect((await handleChatStream(post({ ...question, newConversationId: "x" }))).status).toBe(
      400,
    );
  });

  it("refuses without the AI, without the permission, and a body that is not a question", async () => {
    mocks.context = { permissions: [], modules: ["ai"] };
    expect((await handleChatStream(post(question))).status).toBe(403);
    mocks.context = { permissions: ["ai.create"], modules: [] };
    expect((await handleChatStream(post(question))).status).toBe(403);
    mocks.context = { permissions: ["ai.create"], modules: ["ai"] };
    expect((await handleChatStream(post({ ...question, message: "  " }))).status).toBe(400);
    expect((await handleChatStream(post({ ...question, conversationId: "../x" }))).status).toBe(
      400,
    );
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("5c: a task goes with its values and no text of its own, and one that is off here says why", async () => {
    mocks.request.mockResolvedValue({
      ok: false,
      error: { kind: "http", status: 409, body: { data: { reason: "task_unavailable" } } },
    });
    const rest = { regenerate: false, conversationId: null, tier: "standard" };
    const task = { id: "invite-person", values: { email: "ana@example.com" } };
    const response = await handleChatStream(post({ ...rest, task }));
    expect(response.status).toBe(409);
    expect(await response.json()).toEqual({
      view: { kind: "refused", reason: "task_unavailable" },
    });
    const call = mocks.request.mock.calls[0]?.[0] as { body: Record<string, unknown> };
    expect(call.body).toMatchObject({ task, stream: true });
    expect(call.body).not.toHaveProperty("message");
    // Both at once, or an id that is not one, never reach the backend
    expect((await handleChatStream(post({ ...question, task }))).status).toBe(400);
    expect((await handleChatStream(post({ ...rest, task: { ...task, id: "../x" } }))).status).toBe(
      400,
    );
  });
});
