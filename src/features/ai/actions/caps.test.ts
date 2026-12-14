import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({}))(),
  request: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: () => undefined }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "Accept-Language": "es" }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
vi.mock("@/lib/session", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  can: (context: { permissions?: string[] }, key: string) =>
    context.permissions?.includes(key) === true,
}));

import { setCapAction } from "./caps";

const answer = {
  enabled: true,
  month: "2026-12",
  resets_at: "2027-01-01T00:00:00.000Z",
  mine: { limit: null, source: null, used: 0 },
  wallet: { limit: 2000, used: 1240 },
  roles: [{ code: "sales", name: "Sales", level: 30, monthly_credits: 0 }],
  people: [
    {
      user_id: "u-1",
      name: "Ana",
      email: "ana@example.com",
      role_code: "sales",
      monthly_credits: 800,
      used: 410,
    },
  ],
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { permissions: ["organization.billing"] };
  mocks.request.mockResolvedValue({ ok: true, value: { data: answer } });
});

describe("setCapAction", () => {
  it("sends one cap as the backend wants it and answers the caps it reports", async () => {
    const result = await setCapAction({ scope: "role", subject: "sales", monthlyCredits: 0 });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "PUT",
        path: "/me/credits/caps",
        body: { scope: "role", subject: "sales", monthly_credits: 0 },
        headers: { "Accept-Language": "es" },
      }),
    );
    expect(result).toMatchObject({
      ok: true,
      caps: {
        wallet: { limit: 2000, used: 1240 },
        roles: [{ code: "sales", monthlyCredits: 0 }],
        people: [{ userId: "u-1", roleCode: "sales", monthlyCredits: 800, used: 410 }],
      },
    });
  });

  it("removes a cap with null, and the cap of the company has no subject", async () => {
    await setCapAction({ scope: "wallet", subject: null, monthlyCredits: null });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { scope: "wallet", monthly_credits: null } }),
    );
  });

  it("refuses without the permission, and a change that is not well formed, before any call", async () => {
    mocks.context = { permissions: [] };
    expect(await setCapAction({ scope: "wallet", subject: null, monthlyCredits: 5 })).toEqual({
      view: { kind: "forbidden" },
    });
    mocks.context = { permissions: ["organization.billing"] };
    for (const change of [
      { scope: "wallet", subject: "x", monthlyCredits: 5 },
      { scope: "role", subject: null, monthlyCredits: 5 },
      { scope: "user", subject: "u-1", monthlyCredits: -1 },
      { scope: "user", subject: "u-1", monthlyCredits: 1.5 },
      { scope: "team", subject: "a", monthlyCredits: 1 },
    ]) {
      expect(await setCapAction(change)).toEqual({ view: { kind: "refused" } });
    }
    expect(mocks.request).not.toHaveBeenCalled();
  });
});
