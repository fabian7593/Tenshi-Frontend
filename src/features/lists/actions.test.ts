import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  permissions: [] as string[],
  request: vi.fn(),
  revalidate: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/lib/i18n/backend-language", () => ({ languageHeader: () => Promise.resolve({}) }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () =>
    Promise.resolve({ session: { at: "token" }, context: { permissions: mocks.permissions } }),
}));
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request: mocks.request }),
}));
vi.mock("@/lib/session", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  can: (context: { permissions: string[] }, key: string) => context.permissions.includes(key),
}));

import { orderOptionsAction, removeOptionAction, saveOptionAction } from "./actions";
import { LIST_PERMISSIONS as P } from "./rules";

const done = { ok: true, value: { data: null } };

beforeEach(() => {
  vi.clearAllMocks();
  mocks.permissions = Object.values(P);
  mocks.request.mockResolvedValue(done);
});

describe("saveOptionAction", () => {
  it("adds an option with a name only: no code is asked or sent", async () => {
    const draft = { name: " Dog ", description: "" };
    expect(await saveOptionAction("PET_KIND", null, draft, null)).toEqual({ ok: true });
    const [call] = mocks.request.mock.calls[0] as [Record<string, unknown>];
    expect(call).toMatchObject({ method: "POST", path: "/udc/add", accessToken: "token" });
    expect(call.body).toEqual({ type: "PET_KIND", name: "Dog", description: null });
    expect(mocks.revalidate.mock.calls.flat()).toEqual([
      "/platform/lists",
      "/platform/lists/PET_KIND",
    ]);
  });

  it("edits one with only the names that changed in other languages", async () => {
    const draft = { name: "Dog", description: "Puppies too" };
    await saveOptionAction("PET_KIND", 7, draft, { es: { name: "Perro" }, ja: null });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({
        method: "PUT",
        path: "/udc/edit",
        query: { id: 7 },
        body: {
          type: "PET_KIND",
          name: "Dog",
          description: "Puppies too",
          translations: { es: { name: "Perro" }, ja: null },
        },
      }),
    );
  });

  it("asks for the permission of what it does", async () => {
    const draft = { name: "Dog", description: "" };
    mocks.permissions = [P.read, P.update];
    expect(await saveOptionAction("PET_KIND", null, draft, null)).toEqual({
      view: { kind: "forbidden" },
    });
    mocks.permissions = [P.read, P.create];
    expect(await saveOptionAction("PET_KIND", 7, draft, null)).toEqual({
      view: { kind: "forbidden" },
    });
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("sends nothing that is not an option", async () => {
    const good = { name: "Dog", description: "" };
    const wrong = [
      await saveOptionAction("../users", null, good, null),
      await saveOptionAction("PET_KIND", null, { ...good, name: " " }, null),
      await saveOptionAction("PET_KIND", null, { ...good, name: "x".repeat(101) }, null),
      await saveOptionAction("PET_KIND", -1, good, null),
      await saveOptionAction("PET_KIND", null, good, { es: { code: "X" } }),
    ];
    expect(wrong).toEqual(wrong.map(() => ({ view: { kind: "refused" } })));
    expect(mocks.request).not.toHaveBeenCalled();
  });
});

describe("the order and the removal", () => {
  it("send the whole list, and the option", async () => {
    expect(await orderOptionsAction("PET_KIND", [3, 1, 2])).toEqual({ ok: true });
    expect(mocks.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "PUT",
        path: "/udc/order",
        body: { type: "PET_KIND", ids: [3, 1, 2] },
      }),
    );
    expect(await removeOptionAction("PET_KIND", 3)).toEqual({ ok: true });
    expect(mocks.request).toHaveBeenLastCalledWith(
      expect.objectContaining({ method: "DELETE", path: "/udc/delete", query: { id: 3 } }),
    );
  });

  it("ask for their permission", async () => {
    mocks.permissions = [P.read];
    expect(await orderOptionsAction("PET_KIND", [1])).toEqual({ view: { kind: "forbidden" } });
    expect(await removeOptionAction("PET_KIND", 1)).toEqual({ view: { kind: "forbidden" } });
    expect(mocks.request).not.toHaveBeenCalled();
  });
});
