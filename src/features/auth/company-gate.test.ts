import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext } from "../../../test/helpers";

const mocks = vi.hoisted((): { path: string; context: unknown } => ({
  path: "/account",
  context: null,
}));

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({
  headers: () => Promise.resolve({ get: () => mocks.path }),
}));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/lib/session/server", () => ({
  readSession: vi.fn(),
  requireContext: () => Promise.resolve({ session: { at: "t" }, context: mocks.context }),
}));
vi.mock("@/features/site/server", () => ({ currentCompanySite: () => Promise.resolve(null) }));
vi.mock("./dal/site-access", () => ({ loadSessionContext: vi.fn(), loadGuestContext: vi.fn() }));

const { requireContext } = await import("./require-context");
const { companyGateCovers } = await import("./consent-gate-rules");

/** An account that works in no company yet (multi mode): a new account, or a person of the platform like Irene. */
const withoutCompany = makeContext({ tenancy: "multi", organization: null });

beforeEach(() => {
  mocks.context = withoutCompany;
});

describe("an account without a company", () => {
  it("reaches every page of its account, the one to create a company and the gate of the terms", async () => {
    for (const path of [
      "/account",
      "/account/security",
      "/account/sessions",
      "/account/preferences",
      "/account/privacy",
      "/account/companies",
      "/welcome",
      "/accept-terms",
    ]) {
      mocks.path = `${path}?x=1`;
      await expect(requireContext()).resolves.toMatchObject({ context: withoutCompany });
    }
  });

  it("is sent to /welcome from the rest of the app", async () => {
    for (const path of ["/app", "/org/members", "/platform/users", "/"]) {
      mocks.path = path;
      await expect(requireContext()).rejects.toThrow("REDIRECT /welcome");
    }
    expect(companyGateCovers("/accounts")).toBe(true);
  });

  it("a person who works in a company is never sent there", async () => {
    mocks.context = makeContext({
      tenancy: "multi",
      organization: {
        id: "o1",
        name: "Panadería Luna",
        role: "member",
        closesAt: null,
        kind: "standard",
      },
    });
    mocks.path = "/app";
    await expect(requireContext()).resolves.toBeDefined();
  });

  it("the shell layout never sends to /welcome: it is drawn once for many pages, so the pages decide", () => {
    const layout = readFileSync(join(process.cwd(), "src", "app", "(shell)", "layout.tsx"), "utf8");
    expect(layout).not.toMatch(/redirect\(\s*["']\/welcome/);
  });
});
