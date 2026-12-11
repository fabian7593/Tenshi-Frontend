import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "accept-language": "en" }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
const { getMyHistory } = await import("./wallet");

describe("the history of the wallet", () => {
  it("asks the newest first by id, so movements of the same second keep their order", async () => {
    mocks.request.mockResolvedValue({ ok: false, error: { kind: "http", status: 503 } });
    await getMyHistory({ at: "token" } as never, { page: 1, size: 10, type: "consume" });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/me/credits/history",
        query: { page: 1, size: 10, sort: "id", order: "desc", type: "consume" },
      }),
    );
  });
});
