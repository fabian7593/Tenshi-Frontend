import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  identities: [] as { provider: string }[],
  providers: [] as string[],
}));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: {}, context: { modules: new Set(["oauth"]) } }),
  loadOAuthProviders: () => Promise.resolve(mocks.providers),
  loadFeatures: vi.fn(),
  loadLocales: vi.fn(),
  loadPasswordPolicy: vi.fn(),
}));
vi.mock("./dal/privacy", () => ({
  listIdentities: () => Promise.resolve({ ok: true, value: mocks.identities }),
  listConsents: vi.fn(),
}));

const { ConnectedPage } = await import("./pages");

beforeEach(() => {
  mocks.identities = [];
  mocks.providers = [];
});

describe("ConnectedPage", () => {
  it("goes back to the profile when there is nothing linked and nothing to link", async () => {
    await expect(ConnectedPage()).rejects.toThrow("REDIRECT /account");
  });

  it("opens when a service can be linked, or one is still linked after it was turned off", async () => {
    mocks.providers = ["google"];
    await expect(ConnectedPage()).resolves.toBeTruthy();
    mocks.providers = [];
    mocks.identities = [{ provider: "github" }];
    await expect(ConnectedPage()).resolves.toBeTruthy();
  });
});
