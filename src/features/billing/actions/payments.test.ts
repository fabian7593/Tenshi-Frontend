import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): { tenancy: string; permissions?: Set<string> } => ({ tenancy: "single" }))(),
  cancel: vi.fn(),
  read: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("../dal/payments", () => ({ cancelMyPayment: mocks.cancel, getPayment: mocks.read }));
const { cancelPaymentAction } = await import("./payments");

const is = (status: string) => ({ ok: true, value: { id: 7, status } });
const http = (status: number) => ({
  ok: false,
  error: { kind: "http", status, requestId: "r", message: null, retryAfter: null, body: null },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.context = { tenancy: "single" };
});

describe("cancelPaymentAction", () => {
  it.each([
    ["canceled", "canceled"],
    // The backend asks its provider before it cancels: these two mean «do not pay again»
    ["succeeded", "charged"],
    ["unknown", "unknown"],
  ])("a payment that ended as %s is told as %s", async (status, end) => {
    mocks.cancel.mockResolvedValue(is(status));
    expect(await cancelPaymentAction(7)).toEqual({ end });
  });

  it("a 409 is read from the payment itself, never taken as canceled", async () => {
    mocks.cancel.mockResolvedValue(http(409));
    mocks.read.mockResolvedValue(is("succeeded"));
    expect(await cancelPaymentAction(7)).toEqual({ end: "charged" });
    expect(mocks.read).toHaveBeenCalledWith({ at: "token" }, 7);
  });

  it("says it could not when there was no answer, and asks nothing without the right", async () => {
    mocks.cancel.mockResolvedValue(http(500));
    expect(await cancelPaymentAction(7)).toHaveProperty("view");
    mocks.cancel.mockClear();
    mocks.context = { tenancy: "multi", permissions: new Set() };
    expect(await cancelPaymentAction(7)).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.cancel).not.toHaveBeenCalled();
  });
});
