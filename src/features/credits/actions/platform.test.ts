import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({}))(),
  request: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("@/features/billing/server", () => ({}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
vi.mock("@/lib/session", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  can: (context: { permissions?: string[] }, key: string) =>
    context.permissions?.includes(key) === true,
}));

import { saveActionPriceAction } from "./platform";

const draft = { name: " Export to PDF ", description: "", credits: 8, isActive: true };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { permissions: ["credit_action_price.update"] };
  mocks.request.mockResolvedValue({
    ok: true,
    value: {
      data: {
        id: 1,
        code: "export_pdf",
        name: "Export to PDF",
        description: null,
        credits: 8,
        is_active: true,
        declared: true,
      },
    },
  });
});

describe("saveActionPriceAction", () => {
  it("sends the price, the name, the text and whether it charges; never the code", async () => {
    expect(await saveActionPriceAction(1, draft)).toEqual({ ok: true });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "PUT",
        path: "/credit_action_price/edit",
        query: { id: 1 },
        body: { name: "Export to PDF", description: null, credits: 8, is_active: true },
      }),
    );
  });

  it("asks nothing of the backend without the permission or with a price that is not one", async () => {
    for (const bad of [
      { ...draft, credits: -1 },
      { ...draft, credits: 1.5 },
      { ...draft, name: "  " },
      null,
    ])
      expect(await saveActionPriceAction(1, bad)).toEqual({ view: { kind: "refused" } });
    expect(await saveActionPriceAction(0, draft)).toEqual({ view: { kind: "refused" } });
    mocks.context = { permissions: ["credit_action_price.get_all"] };
    expect(await saveActionPriceAction(1, draft)).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("answers the failure as codes", async () => {
    mocks.request.mockResolvedValue({
      ok: false,
      error: { kind: "http", status: 404, message: null, retryAfter: null, body: { data: null } },
    });
    expect(await saveActionPriceAction(1, draft)).toEqual({
      view: expect.objectContaining({ kind: "notFound" }) as unknown,
    });
  });
});
