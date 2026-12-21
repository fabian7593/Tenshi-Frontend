import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/config/server", () => ({ getConfig: () => ({}) }));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "accept-language": "es" }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
const { getMetrics } = await import("./metrics");

const session = { at: "token" } as never;

beforeEach(() => {
  mocks.request.mockReset();
  mocks.request.mockResolvedValue({ ok: false, error: { kind: "network" } });
});

describe("the business panel", () => {
  it("asks in the language of who reads, so the plans come with their names in it", async () => {
    await getMetrics(session, {});
    expect(mocks.request).toHaveBeenCalledTimes(1);
    for (const [asked] of mocks.request.mock.calls as [{ headers?: Record<string, string> }][])
      expect(asked.headers).toEqual({ "accept-language": "es" });
  });
});
