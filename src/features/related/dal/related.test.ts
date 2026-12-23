import { beforeEach, describe, expect, it, vi } from "vitest";
import type { SessionContext } from "@/lib/session";
import type { SessionData } from "@/lib/session/payload";
import type { RelatedSources } from "@/lib/related";

vi.mock("server-only", () => ({}));
const request = vi.fn();
const allowed = vi.fn<(context: unknown, permission: string) => boolean>(() => true);
vi.mock("@/lib/session", () => ({
  can: (context: unknown, permission: string) => allowed(context, permission),
}));
vi.mock("@/lib/tenshi", async () => {
  const { z } = await import("zod");
  return {
    tenshi: () => ({ request }),
    envelope: (schema: unknown) => z.object({ data: schema as never }),
    listEnvelope: (schema: unknown) => z.object({ data: z.array(schema as never) }),
  };
});

const { relatedChoices, relatedNames, searchRelated } = await import("./related");

const access = { session: { at: "token" } as SessionData, context: {} as SessionContext };
const SOURCES: RelatedSources = {
  service_id: {
    list: "/barberservice/get_all",
    get: "/barberservice/get",
    label: "name",
    permission: "barber_service.get_all",
  },
};
const source = SOURCES.service_id;
const rows = (...data: unknown[]) => ({ ok: true, value: { data } });
const asked = () => request.mock.calls.map(([call]) => call as { path: string; query: object });

beforeEach(() => {
  request.mockReset();
  allowed.mockReset().mockReturnValue(true);
});

describe("searchRelated", () => {
  it("asks for the rows that match, as the person, and gives their names", async () => {
    request.mockResolvedValue(rows({ id: 7, name: " Haircut " }, { id: 8, name: null }));
    expect(await searchRelated(access, source, "  hair ")).toEqual([
      { value: "7", label: "Haircut" },
      { value: "8", label: "#8" },
    ]);
    expect(request).toHaveBeenCalledWith(
      expect.objectContaining({
        path: "/barberservice/get_all",
        accessToken: "token",
        query: { page: 1, size: 50, q: "hair" },
      }),
    );
  });

  it("asks nothing for a field that is not one, or a table the person may not see", async () => {
    expect(await searchRelated(access, undefined, "x")).toBeNull();
    allowed.mockReturnValue(false);
    expect(await searchRelated(access, source, "x")).toBeNull();
    expect(allowed).toHaveBeenCalledWith(access.context, "barber_service.get_all");
    expect(request).not.toHaveBeenCalled();
    allowed.mockReturnValue(true);
    request.mockResolvedValue({ ok: false });
    expect(await searchRelated(access, source, "x")).toBeNull();
  });
});

describe("relatedNames", () => {
  it("names the rows with one call, and looks up only the ones that were not in it", async () => {
    request
      .mockResolvedValueOnce(rows({ id: 1, name: "Haircut" }, { id: 2, name: "Beard" }))
      .mockResolvedValueOnce({ ok: true, value: { data: { id: 900, name: "Old service" } } });
    const names = await relatedNames(access, SOURCES, [
      { service_id: 1 },
      { service_id: 1 },
      { service_id: 900 },
      { service_id: null },
    ]);
    expect(names).toEqual({ service_id: { "1": "Haircut", "900": "Old service" } });
    expect(asked().map((call) => call.path)).toEqual([
      "/barberservice/get_all",
      "/barberservice/get",
    ]);
  });

  it("asks for one row alone when there is only one, and for nothing when there is none", async () => {
    request.mockResolvedValue({ ok: true, value: { data: { id: 3, name: "Shave" } } });
    expect(await relatedNames(access, SOURCES, [{ service_id: 3 }])).toEqual({
      service_id: { "3": "Shave" },
    });
    expect(asked()).toEqual([
      expect.objectContaining({ path: "/barberservice/get", query: { id: "3" } }),
    ]);
    request.mockClear();
    expect(await relatedNames(access, SOURCES, [])).toEqual({ service_id: {} });
    expect(request).not.toHaveBeenCalled();
  });

  it("gives no names, and no error, when the person may not see that table", async () => {
    allowed.mockReturnValue(false);
    expect(await relatedNames(access, SOURCES, [{ service_id: 1 }])).toEqual({ service_id: {} });
    expect(request).not.toHaveBeenCalled();
  });
});

describe("relatedChoices", () => {
  it("offers the first rows, with the one of the row even when it is not among them", async () => {
    request.mockImplementation(({ path }: { path: string }) =>
      Promise.resolve(
        path.endsWith("get_all")
          ? rows({ id: 1, name: "Haircut" })
          : { ok: true, value: { data: { id: 900, name: "Old service" } } },
      ),
    );
    expect(await relatedChoices(access, SOURCES, { service_id: 900 })).toEqual({
      service_id: [
        { value: "900", label: "Old service" },
        { value: "1", label: "Haircut" },
      ],
    });
    expect(await relatedChoices(access, SOURCES)).toEqual({
      service_id: [{ value: "1", label: "Haircut" }],
    });
  });
});
