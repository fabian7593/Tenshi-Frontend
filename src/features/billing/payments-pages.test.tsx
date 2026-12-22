import { Children, isValidElement, type ReactElement } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  details: { ok: true, value: { values: {} } } as unknown,
  agencyName: null as string | null,
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
}));
vi.mock("next-intl/server", () => ({ getTranslations: () => Promise.resolve((key: string) => key) }));
vi.mock("@/features/auth/server", () => ({ loadBilling: vi.fn() }));
vi.mock("@/features/home", () => ({ pageCrumbs: vi.fn() }));
vi.mock("./subscription-pages", () => ({
  openBillingPage: () =>
    Promise.resolve({ access: { session: {}, context: { agencyAccess: null } } }),
}));
vi.mock("./access", () => ({ canManageBilling: () => true }));
vi.mock("./provider-adapters", () => ({ methodsOf: () => [{ provider: "fake" }] }));
vi.mock("./dal/plans", () => ({
  loadPublicPlans: () => Promise.resolve({ ok: true, value: { plans: [], providers: [] } }),
}));
vi.mock("./dal/billing-details", () => ({ getBillingDetails: () => Promise.resolve(mocks.details) }));
vi.mock("./dal/subscription", () => ({
  getMySubscription: () =>
    Promise.resolve({ ok: true, value: { covered: true, coveredBy: mocks.agencyName } }),
}));

const { BillingDetailsPage } = await import("./payments-pages");
const { CoveredCard } = await import("./components/covered-card");

/** The first thing the page shows under its tabs. */
const shown = async () => {
  const page = (await BillingDetailsPage()) as ReactElement<{ children: unknown }>;
  return Children.toArray(page.props.children).find(isValidElement) as ReactElement<{
    agencyName?: string | null;
  }>;
};

beforeEach(() => {
  mocks.agencyName = null;
});

describe("BillingDetailsPage", () => {
  it("says which agency pays in a space it covers, instead of «We could not load this page»", async () => {
    mocks.details = {
      ok: false,
      error: {
        kind: "http",
        status: 409,
        requestId: "r",
        message: null,
        retryAfter: null,
        body: { data: { reason: "covered_by_agency" } },
      },
    };
    mocks.agencyName = "Agencia Horizonte";
    const first = await shown();
    expect(first.type).toBe(CoveredCard);
    expect(first.props.agencyName).toBe("Agencia Horizonte");
  });
});
