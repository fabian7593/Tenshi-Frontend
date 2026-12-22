import { describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ covered: false }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (to: string) => {
    throw new Error(`REDIRECT ${to}`);
  },
}));
vi.mock("next-intl/server", () => ({
  getTranslations: () => Promise.resolve((key: string) => key),
}));
vi.mock("@/features/auth/server", () => ({ loadBilling: vi.fn() }));
vi.mock("@/features/home", () => ({ pageCrumbs: vi.fn() }));
vi.mock("./subscription-pages", () => ({
  openBillingPage: () => Promise.resolve({ access: { session: {}, context: {} } }),
}));
vi.mock("./access", () => ({ canManageBilling: () => true }));
vi.mock("./provider-adapters", () => ({ methodsOf: () => [{ provider: "fake" }] }));
vi.mock("./dal/plans", () => ({
  loadPublicPlans: () => Promise.resolve({ ok: true, value: { plans: [], providers: [] } }),
}));
vi.mock("./dal/billing-details", () => ({
  getBillingDetails: () => Promise.resolve({ ok: true, value: { values: {} } }),
}));
vi.mock("./dal/receipts", () => ({
  listReceipts: () => Promise.resolve({ ok: true, value: { rows: [], total: 0 } }),
  getReceipt: vi.fn(),
}));
vi.mock("./dal/subscription", () => ({
  getMySubscription: () =>
    Promise.resolve({ ok: true, value: { covered: mocks.covered, subscription: null } }),
}));

const { BillingDetailsPage, ReceiptsPage } = await import("./payments-pages");

describe("the pages of the money of a space its agency pays for", () => {
  it("go to the plan, which says who pays: nothing is paid from inside the space", async () => {
    mocks.covered = true;
    await expect(BillingDetailsPage()).rejects.toThrow("REDIRECT /billing");
    await expect(ReceiptsPage()).rejects.toThrow("REDIRECT /billing");
  });

  it("open as usual in a space that pays for itself", async () => {
    mocks.covered = false;
    await expect(BillingDetailsPage()).resolves.toBeTruthy();
  });
});
