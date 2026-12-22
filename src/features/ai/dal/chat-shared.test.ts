import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "accept-language": "es" }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));

import { getConversation } from "./chat";

const PRIVATE = "The salary of Marco is in this file.";
const citation = (n: number, over: Record<string, unknown> = {}) => ({
  n,
  document_id: 40 + n,
  title: `File ${String(n)}`,
  source: `file-${String(n)}.pdf`,
  excerpt: "Returns within 7 days.",
  attachment: false,
  ...over,
});
const wire = (over: Record<string, unknown> = {}) => ({
  id: "c-1",
  title: "Prices",
  updated_date: "2026-12-16T10:00:00.000Z",
  read_only: false,
  messages: [
    { id: 1, role: "user", kind: "message", content: "And the salaries?", credits: 0 },
    {
      id: 2,
      role: "assistant",
      kind: "message",
      content: "It is in the file [1] and in the policy [2].",
      credits: 5,
      usage: { input_tokens: 100, output_tokens: 20, total_tokens: 120 },
      citations: [citation(1, { excerpt: PRIVATE, attachment: true }), citation(2)],
    },
  ],
  summary: { text: "Prices.", until_message_id: 1, credits: 3, date: "2026-12-16T10:00:00.000Z" },
  ...over,
});

interface Asked {
  path: string;
  schema: { parse: (value: unknown) => unknown };
}
/** The conversation, and the files attached to it ([files] `null`: they cannot be read). */
function backend(conversation: unknown, files: unknown[] | null = []) {
  mocks.request.mockImplementation((asked: Asked) => {
    const data = asked.path.endsWith("/attachments") ? files : conversation;
    if (data === null) return Promise.resolve({ ok: false, error: { kind: "http", status: 403 } });
    const status = { id: 1, message: "ok", http_code: 200 };
    return Promise.resolve({ ok: true, value: asked.schema.parse({ status, data }) });
  });
}
const read = async () => {
  const result = await getConversation({ at: "token" } as never, "c-1");
  if (!result.ok) throw new Error("not read");
  return result.value;
};
const file = { id: 41, source: "file-1.pdf", title: "File 1", status: "indexed", char_count: 9 };

beforeEach(() => {
  vi.clearAllMocks();
});

describe("a conversation shared with me", () => {
  it("never brings the passage of a file its owner attached, nor what it cost them", async () => {
    backend(wire({ read_only: true, owner: { id: "u-2", name: "Marco Solís" } }));
    const conversation = await read();
    expect(JSON.stringify(conversation)).not.toContain("salary");
    expect(conversation).toMatchObject({ readOnly: true, owner: "Marco Solís" });
    const answer = conversation.messages[1];
    expect(answer?.citations.map((item) => item.excerpt)).toEqual([null, "Returns within 7 days."]);
    expect(answer).toMatchObject({ credits: 0, tokens: null });
    expect(conversation.summary?.credits).toBe(0);
  });
});

describe("a conversation of mine", () => {
  it("shows the passage of a file attached to it, and what it cost", async () => {
    backend(wire({ shared_with: "organization" }), [file]);
    const conversation = await read();
    expect(conversation).toMatchObject({ readOnly: false, shared: true, owner: null });
    expect(conversation.messages[1]?.citations[0]?.excerpt).toBe(PRIVATE);
    expect(conversation.messages[1]?.credits).toBe(5);
  });

  it("hides the passage in my copy of a shared one, where the file does not come", async () => {
    backend(wire(), []);
    expect(JSON.stringify(await read())).not.toContain("salary");
    backend(wire(), null);
    expect(JSON.stringify(await read())).not.toContain("salary");
  });

  it("keeps under an answer what the memory kept with it, also after a reload", async () => {
    const answer = {
      id: 2,
      role: "assistant",
      kind: "message",
      content: "Done.",
      remembered: [{ id: 7, text: "I prefer the reports as a table" }],
    };
    backend(wire({ messages: [{ id: 1, role: "user", kind: "message", content: "Hi" }, answer] }));
    const conversation = await read();
    expect(conversation.messages[0]?.memory).toBeNull();
    expect(conversation.messages[1]?.memory).toMatchObject({
      active: true,
      saved: [{ id: 7, text: "I prefer the reports as a table" }],
      refused: null,
      pending: false,
      credits: 0,
    });
  });

  it("does not read the files when no answer cites one", async () => {
    backend(wire({ messages: [] }));
    await read();
    expect(mocks.request).toHaveBeenCalledTimes(1);
  });
});
