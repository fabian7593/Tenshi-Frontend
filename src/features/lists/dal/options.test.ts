import { beforeEach, describe, expect, it, vi } from "vitest";
import { filterOptions, nameIn } from "@/lib/lists";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";

vi.mock("server-only", () => ({}));
vi.mock("next-intl/server", () => ({
  getTranslations: (namespace: string) => Promise.resolve((key: string) => `<${namespace}.${key}>`),
}));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "x-tenshi-lang": "es" }),
}));
const request = vi.fn();
const on = vi.fn<(context: unknown, module: string) => boolean>(() => true);
vi.mock("@/lib/session", () => ({
  hasModule: (context: unknown, module: string) => on(context, module),
}));
vi.mock("@/lib/tenshi", async () => {
  const { z } = await import("zod");
  return {
    tenshi: () => ({ request }),
    envelope: (schema: unknown) => z.object({ data: schema as never }),
  };
});

const { fieldLists } = await import("./options");

const access = { session: { at: "token" } as SessionData, context: {} as SessionContext };
const SOURCES = { kind: "PET_KIND" };
const answer = {
  ok: true,
  value: {
    data: [
      { code: "PET_KIND_DOG", name: "Perro", is_active: true },
      { code: "PET_KIND_FERRET", name: "Hurón", is_active: false },
    ],
  },
};

beforeEach(() => {
  request.mockReset().mockResolvedValue(answer);
  on.mockReset().mockReturnValue(true);
});

describe("fieldLists", () => {
  it("asks for the list of the field, as the person and in their language", async () => {
    const { kind } = await fieldLists(access, SOURCES);
    expect(request).toHaveBeenCalledTimes(1);
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/udc/options",
        accessToken: "token",
        query: { type: "PET_KIND" },
        headers: { "x-tenshi-lang": "es" },
      }),
    );
    expect(kind).toEqual({
      ready: true,
      options: [
        { value: "PET_KIND_DOG", label: "Perro", state: "active" },
        { value: "PET_KIND_FERRET", label: "Hurón", state: "removed" },
      ],
    });
  });

  it("names a removed option, and says that a code nobody knows has no name", async () => {
    const { kind } = await fieldLists(access, SOURCES, [
      { kind: "PET_KIND_FERRET" },
      { kind: "PET_KIND_GONE" },
      { kind: "PET_KIND_GONE" },
      { kind: null },
      {},
    ]);
    expect(nameIn(kind, "PET_KIND_FERRET")).toBe("Hurón");
    expect(nameIn(kind, "PET_KIND_GONE")).toBe("<ui.list.unknown>");
    expect(kind?.options).toHaveLength(3);
    expect(filterOptions(kind, undefined)).toHaveLength(2);
  });

  it("without the module it asks nothing, and the screen still opens", async () => {
    on.mockReturnValue(false);
    const { kind } = await fieldLists(access, SOURCES, [{ kind: "PET_KIND_DOG" }]);
    expect(on).toHaveBeenCalledWith(access.context, "udc");
    expect(request).not.toHaveBeenCalled();
    expect(kind?.ready).toBe(false);
    expect(nameIn(kind, "PET_KIND_DOG")).toBe("<ui.list.unknown>");
  });

  it("a list that answers 404 is one without options, not a broken screen", async () => {
    request.mockResolvedValue({ ok: false, error: { status: 404 } });
    expect(await fieldLists(access, SOURCES)).toEqual({ kind: { ready: false, options: [] } });
  });
});
