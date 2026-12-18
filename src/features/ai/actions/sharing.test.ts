import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({}))(),
  request: vi.fn(),
}));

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
  hasModule: () => true,
  can: (context: { permissions?: string[] }, key: string) =>
    context.permissions?.includes(key) === true,
}));

import {
  copyConversationAction,
  findPeopleAction,
  saveShareAction,
  sharedAction,
  shareStateAction,
} from "./sharing";

interface Asked {
  path: string;
  method?: string;
  schema: { parse: (value: unknown) => unknown };
}
/** The backend answers [data], read with the schema of the web as the client does. */
const answers = (data: unknown, pagination?: unknown) => {
  mocks.request.mockImplementation((asked: Asked) =>
    Promise.resolve({
      ok: true,
      value: asked.schema.parse({
        status: { id: 1, message: "ok", http_code: 200 },
        data,
        ...(pagination === undefined ? {} : { pagination }),
      }),
    }),
  );
};
/** An ordinary member: the people are chosen without `organization.member_read`. */
const MINE = ["ai.get_all", "ai.get_by_id", "ai.create", "ai.update"];

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = {
    permissions: MINE,
    organization: { id: "org-1", name: "Panadería Luna" },
    user: { id: "u-1" },
  };
});

describe("sharing one of my conversations", () => {
  it("reads who reads it and saves the people by their id", async () => {
    answers({ conversation_id: "c-1", audience: "people", people: [{ id: "u-2", name: "Marco" }] });
    await expect(shareStateAction("c-1")).resolves.toMatchObject({
      ok: true,
      share: { audience: "people", people: [{ id: "u-2" }] },
    });
    await saveShareAction("c-1", { audience: "people", userIds: ["u-2"] });
    expect(mocks.request).toHaveBeenLastCalledWith(
      expect.objectContaining({
        method: "PUT",
        path: "/ai/conversations/c-1/share",
        body: { audience: "people", user_ids: ["u-2"] },
      }),
    );
  });

  it("sends no people with another audience, which the backend refuses", async () => {
    answers({ conversation_id: "c-1", audience: "none", people: [] });
    await saveShareAction("c-1", { audience: "none", userIds: ["u-2"] });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({ body: { audience: "none" } }),
    );
  });

  it("asks nothing without the permission, outside a company or with something odd", async () => {
    mocks.context = { ...mocks.context, permissions: ["ai.get_by_id"] };
    const body = { audience: "organization", userIds: [] };
    await expect(saveShareAction("c-1", body)).resolves.toMatchObject({
      view: { kind: "forbidden" },
    });
    mocks.context = { ...mocks.context, permissions: MINE, organization: null };
    await expect(saveShareAction("c-1", body)).resolves.toMatchObject({
      view: { kind: "forbidden" },
    });
    mocks.context = { ...mocks.context, organization: { id: "org-1", name: "Panadería Luna" } };
    await expect(saveShareAction("../users", body)).resolves.toMatchObject({
      view: { kind: "refused" },
    });
    await expect(
      saveShareAction("c-1", { audience: "everybody", userIds: [] }),
    ).resolves.toMatchObject({ view: { kind: "refused" } });
    expect(mocks.request).not.toHaveBeenCalled();
  });
});

describe("the people to choose from", () => {
  it("finds them by name in the backend, for any member, and keeps only their names", async () => {
    answers([{ id: "u-2", name: "Marco Solís", email: "marco@example.com" }]);
    await expect(findPeopleAction(" mar ")).resolves.toEqual({
      ok: true,
      people: [{ id: "u-2", name: "Marco Solís" }],
    });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({ path: "/ai/conversations/people", query: { q: "mar" } }),
    );
    await findPeopleAction("");
    expect(mocks.request.mock.lastCall?.[0]).not.toHaveProperty("query");
  });

  it("asks nothing for who may not share, nor with something odd", async () => {
    await expect(findPeopleAction("a".repeat(101))).resolves.toMatchObject({
      view: { kind: "refused" },
    });
    mocks.context = { ...mocks.context, permissions: ["ai.get_by_id"] };
    await expect(findPeopleAction("")).resolves.toMatchObject({ view: { kind: "forbidden" } });
    expect(mocks.request).not.toHaveBeenCalled();
  });
});

describe("what others share with me", () => {
  it("reads a page with who shares each one", async () => {
    answers(
      [
        { id: "c-7", title: "Prices", owner: { id: "u-2", name: "Marco Solís" } },
        { id: "c-8", title: "Returns", owner: { id: null, name: null } },
      ],
      { total: 12, page: 2, size: 20, total_pages: 1 },
    );
    await expect(sharedAction(2)).resolves.toEqual({
      ok: true,
      page: {
        rows: [
          { id: "c-7", title: "Prices", owner: "Marco Solís" },
          { id: "c-8", title: "Returns", owner: null },
        ],
        total: 12,
      },
    });
  });

  it("makes my own copy and answers its id; without the permission to ask, none", async () => {
    answers({ id: "c-9", copied_from: "c-7", messages: 4 });
    await expect(copyConversationAction("c-7")).resolves.toEqual({ ok: true, id: "c-9" });
    expect(mocks.request).toHaveBeenCalledWith(
      expect.objectContaining({ method: "POST", path: "/ai/conversations/c-7/copy" }),
    );
    mocks.context = { ...mocks.context, permissions: ["ai.get_all"] };
    await expect(copyConversationAction("c-7")).resolves.toMatchObject({
      view: { kind: "forbidden" },
    });
  });
});
