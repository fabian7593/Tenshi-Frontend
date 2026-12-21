import { beforeEach, describe, expect, it, vi } from "vitest";
import type { LinkInvitation } from "../link-invitation-rules";

const mocks = vi.hoisted(() => ({
  token: null as string | null,
  link: { kind: "unknown" },
  clearInvitationToken: vi.fn(),
  accept: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/session/write", () => ({
  clearInvitationToken: mocks.clearInvitationToken,
  clearSessionCookie: vi.fn(),
  readInvitationToken: () => Promise.resolve(mocks.token),
  readPlanIntent: vi.fn(),
  writeClosingHidden: vi.fn(),
}));
vi.mock("@/features/auth/server", () => ({
  enterCompany: () => Promise.resolve({ ok: true, value: undefined }),
  requireContext: vi.fn(),
  requireGuestContext: () => Promise.resolve({ session: { at: "a" }, context: {} }),
}));
vi.mock("@/features/site/server", () => ({ currentCompanySite: () => Promise.resolve(null) }));
vi.mock("../dal/company", () => ({
  acceptInvitation: vi.fn(),
  acceptMyInvitation: mocks.accept,
  addCompany: vi.fn(),
  closeCompany: vi.fn(),
  leaveCompany: vi.fn(),
  renameCompany: vi.fn(),
  undoClose: vi.fn(),
}));
vi.mock("../dal/link-invitation", () => ({
  readLinkInvitation: () => Promise.resolve(mocks.link as LinkInvitation),
}));

const { joinMyInvitationAction } = await import("./company");

const found = (id: string): LinkInvitation => ({
  kind: "found",
  id,
  company: "Acme Inc.",
  agency: null,
  role: "Member",
  emailHint: "i***@example.com",
  status: "accepted",
  expiresAt: null,
});

describe("joining with an invitation of the list", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.token = "token-of-the-email";
    mocks.accept.mockResolvedValue({ ok: true, value: { organizationId: "9" } });
  });

  it("forgets the link of the email when it was this same invitation", async () => {
    mocks.link = found("12");
    await expect(joinMyInvitationAction("12")).rejects.toThrow("REDIRECT /app");
    expect(mocks.clearInvitationToken).toHaveBeenCalledTimes(1);
  });

  it("keeps the link of another invitation, and never reads one that is not there", async () => {
    mocks.link = found("13");
    await expect(joinMyInvitationAction("12")).rejects.toThrow("REDIRECT /app");
    mocks.token = null;
    await expect(joinMyInvitationAction("12")).rejects.toThrow("REDIRECT /app");
    expect(mocks.clearInvitationToken).not.toHaveBeenCalled();
  });

  it("takes only a plain id from the browser", async () => {
    expect(await joinMyInvitationAction("../5")).toEqual({
      view: { kind: "refused", reason: "not_found" },
    });
    expect(mocks.accept).not.toHaveBeenCalled();
  });
});
