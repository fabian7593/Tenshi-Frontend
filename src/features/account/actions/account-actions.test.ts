import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext } from "../../../../test/helpers";

const mocks = vi.hoisted(() => ({
  requireContext: vi.fn(),
  saveProfile: vi.fn(),
  changePassword: vi.fn(),
  deleteAccount: vi.fn(),
  closeSession: vi.fn(),
  listSessions: vi.fn(),
  clearSessionCookie: vi.fn(),
  writeLocaleCookie: vi.fn(),
  writeSessionCookie: vi.fn(),
  setConsent: vi.fn(),
  confirmTwoFactor: vi.fn(),
  disableTwoFactor: vi.fn(),
  startTwoFactor: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/features/auth/server", () => ({ requireContext: mocks.requireContext }));
vi.mock("@/lib/session/write", () => ({
  clearSessionCookie: mocks.clearSessionCookie,
  writeLocaleCookie: mocks.writeLocaleCookie,
  writeSessionCookie: mocks.writeSessionCookie,
}));
vi.mock("../dal/profile", () => ({
  saveProfile: mocks.saveProfile,
  changePassword: mocks.changePassword,
}));
vi.mock("../dal/privacy", () => ({
  deleteAccount: mocks.deleteAccount,
  setConsent: mocks.setConsent,
  linkIdentity: vi.fn(),
  unlinkIdentity: vi.fn(),
}));
vi.mock("../dal/security", () => ({
  closeSession: mocks.closeSession,
  listSessions: mocks.listSessions,
  confirmTwoFactor: mocks.confirmTwoFactor,
  disableTwoFactor: mocks.disableTwoFactor,
  startTwoFactor: mocks.startTwoFactor,
}));

const { saveProfileAction, changePasswordAction } = await import("./profile");
const { deleteAccountAction, setConsentAction } = await import("./privacy");
const { closeOtherSessionsAction, closeSessionAction } = await import("./sessions");
const { confirmTwoFactorAction, disableTwoFactorAction, startTwoFactorAction } =
  await import("./security");

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const http = (status: number, body: unknown = null) => ({
  ok: false as const,
  error: { kind: "http" as const, status, requestId: "r", message: null, retryAfter: null, body },
});
const session = { at: "token" };
const asUser = (permissions: string[]) =>
  mocks.requireContext.mockResolvedValue({
    session,
    context: makeContext({ permissions: new Map(permissions.map((key) => [key, "all"] as const)) }),
  });

beforeEach(() => {
  vi.clearAllMocks();
  asUser(["user.update"]);
});

describe("profile and password", () => {
  it("lets every signed-in user edit themselves (no permission needed)", async () => {
    asUser([]);
    mocks.saveProfile.mockResolvedValueOnce({ ok: true, value: null });
    expect(await saveProfileAction({}, form({ firstName: "Ana", lastName: "Rojas" }))).toEqual({
      ok: true,
    });
    mocks.changePassword.mockResolvedValueOnce({ ok: true, value: null });
    expect(
      await changePasswordAction({}, form({ currentPassword: "old", password: "New1!aaaa" })),
    ).toEqual({ ok: true });
  });

  it("validates, saves the five fields and maps a refusal", async () => {
    expect(
      (await saveProfileAction({}, form({ firstName: "", lastName: "R" }))).fields,
    ).toMatchObject({
      firstName: "required",
    });
    expect(
      (
        await saveProfileAction(
          {},
          form({ firstName: "A", lastName: "R", avatarUrl: "javascript:alert(1)" }),
        )
      ).fields,
    ).toEqual({ avatarUrl: "invalidUrl" });
    mocks.saveProfile.mockResolvedValueOnce({ ok: true, value: null });
    expect(
      await saveProfileAction(
        {},
        form({ firstName: "Ana", lastName: "Rojas", language: "es", avatarUrl: "/avatars/a.png" }),
      ),
    ).toEqual({ ok: true });
    expect(mocks.saveProfile.mock.calls[0]?.[1]).toEqual({
      firstName: "Ana",
      lastName: "Rojas",
      phone: null,
      language: "es",
      avatarUrl: "/avatars/a.png",
    });
    mocks.saveProfile.mockResolvedValueOnce(http(403, { info: "no" }));
    expect((await saveProfileAction({}, form({ firstName: "Ana", lastName: "Rojas" }))).error).toBe(
      "forbidden",
    );
    mocks.saveProfile.mockResolvedValueOnce(http(429));
    expect((await saveProfileAction({}, form({ firstName: "Ana", lastName: "Rojas" }))).error).toBe(
      "tooManyRequests",
    );
    mocks.saveProfile.mockResolvedValueOnce(
      http(400, { info: "Bad phone", data: { field: "phone_number" } }),
    );
    const refused = await saveProfileAction({}, form({ firstName: "Ana", lastName: "Rojas" }));
    expect(refused).toMatchObject({
      error: "backend",
      backend: { kind: "refused", field: "phone_number" },
    });
    expect(JSON.stringify(refused)).not.toContain("Bad phone");
    mocks.saveProfile.mockResolvedValueOnce({
      ok: false,
      error: { kind: "network", requestId: "r", message: "x" },
    });
    expect((await saveProfileAction({}, form({ firstName: "Ana", lastName: "Rojas" }))).error).toBe(
      "unavailable",
    );
  });

  it("turns the page to the language of the profile, only when it changed and it was saved", async () => {
    const save = (language: string) =>
      saveProfileAction({}, form({ firstName: "Ana", lastName: "Rojas", language }));
    mocks.requireContext.mockResolvedValue({
      session: { at: "token", locale: "en" },
      context: makeContext(),
    });
    mocks.saveProfile.mockResolvedValue({ ok: true, value: null });
    await save("pt-BR");
    expect(mocks.writeLocaleCookie).toHaveBeenCalledWith("pt-BR");
    expect(mocks.writeSessionCookie).toHaveBeenCalledWith({ at: "token", locale: "pt-BR" });
    mocks.writeLocaleCookie.mockClear();
    await save("en");
    // A language this web has no texts for is saved in the account and the page stays as it is
    await save("fr");
    mocks.saveProfile.mockResolvedValue(http(429));
    await save("ja");
    expect(mocks.writeLocaleCookie).not.toHaveBeenCalled();
  });

  it("changes the password with the current one and maps each refusal", async () => {
    const both = { currentPassword: "old", password: "abc" };
    mocks.changePassword.mockResolvedValueOnce(
      http(400, { data: { field: "password", rules: ["too_short", "common_password"] } }),
    );
    expect(await changePasswordAction({}, form(both))).toEqual({
      fields: { password: "weakPassword" },
      passwordRules: ["too_short", "common_password"],
    });
    expect(mocks.changePassword.mock.calls[0]?.[1]).toEqual({
      currentPassword: "old",
      password: "abc",
    });
    mocks.changePassword.mockResolvedValueOnce(
      http(400, {
        info: "The current password is not correct",
        data: { reason: "current_password_wrong" },
      }),
    );
    expect(await changePasswordAction({}, form(both))).toEqual({
      fields: { currentPassword: "wrongPassword" },
    });
    mocks.changePassword.mockResolvedValueOnce(
      http(400, {
        info: "The new password must be different from the current one",
        data: { reason: "same_as_current" },
      }),
    );
    expect(await changePasswordAction({}, form(both))).toEqual({
      fields: { password: "samePassword" },
    });
    mocks.changePassword.mockResolvedValueOnce(http(400, { info: "Refused text" }));
    const refusedText = await changePasswordAction({}, form(both));
    expect(refusedText.error).toBe("backend");
    expect(JSON.stringify(refusedText)).not.toContain("Refused text");
    mocks.changePassword.mockResolvedValueOnce(http(429));
    expect((await changePasswordAction({}, form(both))).error).toBe("tooManyRequests");
    expect((await changePasswordAction({}, form({ password: "abc" }))).fields).toEqual({
      currentPassword: "required",
    });
    expect((await changePasswordAction({}, form({ currentPassword: "old" }))).fields).toEqual({
      password: "required",
    });
  });
});
describe("delete account", () => {
  it("needs the email typed exactly, and the password or a code", async () => {
    expect(
      await deleteAccountAction({}, form({ confirmation: "other@example.com", password: "pw" })),
    ).toEqual({ error: "invalid" });
    expect(await deleteAccountAction({}, form({ confirmation: "user@example.com" }))).toEqual({
      error: "invalid",
    });
    expect(mocks.deleteAccount).not.toHaveBeenCalled();
  });

  it("shows the backend message (last super admin) and otherwise ends the session", async () => {
    mocks.deleteAccount.mockResolvedValueOnce(
      http(409, {
        info: "The last active super admin cannot be deleted",
        data: { reason: "last_super_admin" },
      }),
    );
    expect(
      await deleteAccountAction({}, form({ confirmation: "user@example.com", password: "pw" })),
    ).toMatchObject({ error: "backend", backend: { kind: "refused", reason: "last_super_admin" } });
    mocks.deleteAccount.mockResolvedValueOnce({ ok: true, value: null });
    await expect(
      deleteAccountAction({}, form({ confirmation: "user@example.com", code: "123456" })),
    ).rejects.toThrow("REDIRECT /sign-in");
    expect(mocks.deleteAccount.mock.calls[1]?.[1]).toEqual({ code: "123456" });
    expect(mocks.clearSessionCookie).toHaveBeenCalled();
  });
});

describe("consents and sessions", () => {
  it("grants a known consent with its version and refuses an unknown one", async () => {
    mocks.setConsent.mockResolvedValue({ ok: true, value: null });
    expect(await setConsentAction({ type: "marketing", granted: true })).toEqual({ ok: true });
    expect(mocks.setConsent.mock.calls[0]?.[1]).toMatchObject({
      type: "marketing",
      granted: true,
      version: "2026-01",
    });
    expect(await setConsentAction({ type: "weird", granted: true })).toEqual({ error: "invalid" });
  });

  it("closes one session, or every other one", async () => {
    mocks.closeSession.mockResolvedValue({ ok: true, value: null });
    expect(await closeSessionAction("abc")).toEqual({ ok: true });
    expect(await closeSessionAction("")).toEqual({ error: "invalid" });
    mocks.listSessions.mockResolvedValueOnce({
      ok: true,
      value: [
        { id: "a", current: true },
        { id: "b", current: false },
        { id: "c", current: false },
      ],
    });
    expect(await closeOtherSessionsAction()).toEqual({ ok: true });
    expect(mocks.closeSession.mock.calls.map((call) => (call as unknown[])[1])).toEqual([
      "abc",
      "b",
      "c",
    ]);
    mocks.listSessions.mockResolvedValueOnce(http(500));
    expect((await closeOtherSessionsAction()).error).toBe("unavailable");
  });
});

describe("two-factor", () => {
  it("draws the QR on the server and keeps the secret for the manual key", async () => {
    mocks.startTwoFactor.mockResolvedValueOnce({
      ok: true,
      value: { uri: "otpauth://totp/T:a?secret=ABC", secret: "ABC" },
    });
    const result = await startTwoFactorAction();
    expect(result.setup?.secret).toBe("ABC");
    expect(result.setup?.qr.startsWith("data:image/svg+xml;base64,")).toBe(true);
    mocks.startTwoFactor.mockResolvedValueOnce(http(429));
    expect((await startTwoFactorAction()).error).toBe("tooManyRequests");
  });

  it("confirms with a 6-digit code and returns the recovery codes once", async () => {
    expect((await confirmTwoFactorAction({}, form({ code: "12" }))).fields).toEqual({
      code: "required",
    });
    mocks.confirmTwoFactor.mockResolvedValueOnce({ ok: true, value: ["A-B-C"] });
    expect(await confirmTwoFactorAction({}, form({ code: "123456" }))).toEqual({
      ok: true,
      recoveryCodes: ["A-B-C"],
    });
    mocks.confirmTwoFactor.mockResolvedValueOnce(http(401, { info: "Incorrect" }));
    // The text of the API never gets to the form: only its stable codes do
    const refused = await confirmTwoFactorAction({}, form({ code: "123456" }));
    expect(refused.error).toBe("backend");
    expect(JSON.stringify(refused)).not.toContain("Incorrect");
  });

  it("turns off only with the password and a code", async () => {
    expect(
      (await disableTwoFactorAction({}, form({ password: "", code: "" }))).fields,
    ).toMatchObject({ password: "required" });
    mocks.disableTwoFactor.mockResolvedValueOnce({ ok: true, value: null });
    expect(await disableTwoFactorAction({}, form({ password: "pw", code: "123456" }))).toEqual({
      ok: true,
    });
  });
});
