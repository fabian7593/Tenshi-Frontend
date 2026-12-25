import { beforeEach, expect, it, vi } from "vitest";
import type { SessionData } from "@/lib/session/payload";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/i18n/backend-language", () => ({
  languageHeader: () => Promise.resolve({ "x-tenshi-lang": "ja" }),
}));
const request = vi.fn();
vi.mock("@/lib/tenshi", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  tenshi: () => ({ request }),
}));

const { listLists, listOptions } = await import("./lists");
const session = { at: "token" } as SessionData;
const row = (id: number) => ({ id, name: `Option ${String(id)}`, code: "X", position: id });

beforeEach(() => {
  request.mockReset();
});

it("reads the lists with their name in the language of the reader", async () => {
  const list = { type: "PET_KIND", name: "ペットの種類", items: 3, used: true };
  request.mockResolvedValue({ ok: true, value: { data: [list] } });
  expect(await listLists(session)).toEqual({ ok: true, value: [{ ...list, description: null }] });
  expect(request).toHaveBeenCalledWith(
    expect.objectContaining({ path: "/udc/lists", headers: { "x-tenshi-lang": "ja" } }),
  );
});

it("reads every option of a list, page by page, without its code", async () => {
  const first = Array.from({ length: 100 }, (_, index) => row(index + 1));
  request
    .mockResolvedValueOnce({ ok: true, value: { data: first } })
    .mockResolvedValueOnce({ ok: true, value: { data: [row(101)] } });
  const options = await listOptions(session, "PET_KIND");
  expect(options.ok && options.value).toHaveLength(101);
  expect(options.ok && options.value[100]).toEqual({
    id: 101,
    name: "Option 101",
    description: null,
    translations: {},
  });
  expect(request.mock.calls.map(([call]) => (call as { query: object }).query)).toEqual([
    { type: "PET_KIND", page: 1, size: 100 },
    { type: "PET_KIND", page: 2, size: 100 },
  ]);
});

it("says when it could not read them", async () => {
  request.mockResolvedValue({ ok: false, error: { kind: "network" } });
  expect((await listOptions(session, "PET_KIND")).ok).toBe(false);
  expect((await listLists(session)).ok).toBe(false);
});
