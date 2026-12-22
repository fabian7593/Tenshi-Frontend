import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext } from "../../../../test/helpers";

const mocks = vi.hoisted(() => ({
  requireContext: vi.fn(),
  createUser: vi.fn(),
  updateUser: vi.fn(),
  deleteUser: vi.fn(),
  changeUserRole: vi.fn(),
  closeUserSessions: vi.fn(),
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));
vi.mock("@/features/auth/server", () => ({ requireContext: mocks.requireContext }));
vi.mock("../dal/users", () => mocks);

const {
  changeRoleAction,
  closeUserSessionsAction,
  createUserAction,
  deleteUsersAction,
  setStatusAction,
  updateUserAction,
} = await import("./users");

const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [name, value] of Object.entries(values)) data.set(name, value);
  return data;
};
const http = (status: number, body: unknown = null) => ({
  ok: false as const,
  error: { kind: "http" as const, status, requestId: "r", message: null, retryAfter: null, body },
});
const as = (permissions: string[]) =>
  mocks.requireContext.mockResolvedValue({
    session: { at: "t" },
    context: makeContext({ permissions: new Map(permissions.map((key) => [key, "all"] as const)) }),
  });
const valid = {
  firstName: "Zoe",
  lastName: "Z",
  email: "zoe@example.com",
  password: "Abcdef1!",
  roleCode: "client",
};

beforeEach(() => {
  vi.clearAllMocks();
  as(["user.create", "user.update", "user.delete", "role.assign", "session.revoke"]);
});

describe("users actions", () => {
  it("every action asks for its permission first", async () => {
    as([]);
    expect(await createUserAction({}, form(valid))).toEqual({ error: "forbidden" });
    expect(await updateUserAction({}, form(valid))).toEqual({ error: "forbidden" });
    expect(await setStatusAction(["1"], true)).toEqual({ error: "forbidden" });
    expect(await deleteUsersAction(["1"])).toEqual({ error: "forbidden" });
    expect(await changeRoleAction("1", "client")).toEqual({ error: "forbidden" });
    expect(await closeUserSessionsAction("1")).toEqual({ error: "forbidden" });
    expect(mocks.createUser).not.toHaveBeenCalled();
  });

  it("a new account gets the language chosen for it; a language the web does not have is refused", async () => {
    mocks.createUser.mockResolvedValueOnce({ ok: true, value: { id: "n-2" } });
    await expect(createUserAction({}, form({ ...valid, language: "ja" }))).rejects.toThrow(
      "REDIRECT /platform/users/n-2",
    );
    expect(mocks.createUser).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ language: "ja" }),
    );
    expect((await createUserAction({}, form({ ...valid, language: "xx" }))).fields).toHaveProperty(
      "language",
    );
  });

  it("creates a user and goes to its page; shows the rules of the policy that failed", async () => {
    expect((await createUserAction({}, form({ ...valid, email: "bad" }))).fields).toMatchObject({
      email: "invalidEmail",
    });
    mocks.createUser.mockResolvedValueOnce({ ok: true, value: { id: "n-1" } });
    await expect(createUserAction({}, form(valid))).rejects.toThrow("REDIRECT /platform/users/n-1");
    mocks.createUser.mockResolvedValueOnce(
      http(400, { data: { field: "password", rules: ["common_password"] } }),
    );
    expect(await createUserAction({}, form(valid))).toEqual({
      fields: { password: "weakPassword" },
      passwordRules: ["common_password"],
    });
    mocks.createUser.mockResolvedValueOnce(
      http(403, { info: "The role is not below the level of the actor" }),
    );
    const refused = await createUserAction({}, form(valid));
    expect(refused).toMatchObject({ error: "forbidden", backend: { kind: "forbidden" } });
    expect(JSON.stringify(refused)).not.toContain("not below the level");
  });

  it("edits, activates, deactivates and deletes, validating the ids", async () => {
    mocks.updateUser.mockResolvedValue({ ok: true, value: null });
    mocks.deleteUser.mockResolvedValue({ ok: true, value: null });
    expect(await updateUserAction({}, form({ ...valid, id: "u-1", status: "active" }))).toEqual({
      ok: true,
    });
    expect(
      (await updateUserAction({}, form({ ...valid, id: "u-1", status: "weird" }))).fields,
    ).toBeDefined();
    expect(await setStatusAction(["u-1", "u-2"], false)).toEqual({ ok: true });
    expect(mocks.updateUser.mock.calls.at(-1)?.[2]).toEqual({ status: "suspended" });
    expect(await setStatusAction([], true)).toEqual({ error: "invalid" });
    expect(await deleteUsersAction(["../x"])).toEqual({ error: "invalid" });
    expect(await deleteUsersAction(["u-1"])).toEqual({ ok: true });
    mocks.deleteUser.mockResolvedValueOnce(http(404));
    expect((await deleteUsersAction(["u-9"])).error).toBe("notFound");
  });

  it("shows the refusal of the backend for a role the actor does not fully hold", async () => {
    mocks.changeUserRole.mockResolvedValueOnce(
      http(403, { info: "You cannot give a role whose permissions you do not fully hold" }),
    );
    const refused = await changeRoleAction("u-1", "super_admin");
    expect(refused).toMatchObject({ error: "forbidden", backend: { kind: "forbidden" } });
    expect(JSON.stringify(refused)).not.toContain("fully hold");
    mocks.changeUserRole.mockResolvedValueOnce({ ok: true, value: null });
    expect(await changeRoleAction("u-1", "client")).toEqual({ ok: true });
    expect(await changeRoleAction("", "client")).toEqual({ error: "invalid" });
    mocks.changeUserRole.mockResolvedValueOnce({
      ok: false,
      error: { kind: "timeout", requestId: "r", timeoutMs: 1 },
    });
    expect((await changeRoleAction("u-1", "client")).error).toBe("unavailable");
    mocks.changeUserRole.mockResolvedValueOnce(http(500));
    expect((await changeRoleAction("u-1", "client")).error).toBe("unavailable");
  });

  it("closes one session or all of them", async () => {
    mocks.closeUserSessions.mockResolvedValue({ ok: true, value: null });
    expect(await closeUserSessionsAction("u-1")).toEqual({ ok: true });
    expect(await closeUserSessionsAction("u-1", "s-1")).toEqual({ ok: true });
    expect(mocks.closeUserSessions.mock.calls[1]?.slice(1)).toEqual(["u-1", "s-1"]);
    expect(await closeUserSessionsAction("bad id")).toEqual({ error: "invalid" });
  });
});
