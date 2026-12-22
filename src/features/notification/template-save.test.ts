import { beforeEach, describe, expect, it, vi } from "vitest";
import { makeContext } from "../../../test/helpers";

const mocks = vi.hoisted(() => {
  const now: { context: unknown } = { context: null };
  return Object.assign(now, { add: vi.fn(), edit: vi.fn(), list: vi.fn(), revalidate: vi.fn() });
});
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
}));
vi.mock("./dal/notification.generated", () => ({ editNotification: mocks.edit }));
vi.mock("./dal/versions", () => ({ addVersion: mocks.add, listVersions: mocks.list }));

import { saveTemplateAction } from "./template-save";

const person = (keys: readonly string[]) =>
  makeContext({ permissions: new Map(keys.map((key) => [key, "all"] as const)) });
const version = (language: string, id: string | null = null, over = {}) => ({
  id,
  language,
  texts: { subject: `Hi ${language}`, email_message: "Hello", ...over },
});
const settings = { type: "GENERAL", email_template: null, required_send_email: true };
const fresh = (...versions: unknown[]) => ({
  isNew: true,
  code: "luna_welcome",
  sharedId: null,
  settings,
  versions,
});
const refused = (status: number, reason?: string) => ({
  ok: false,
  error: { kind: "http", status, requestId: "r", body: { data: { reason } } },
});

beforeEach(() => {
  vi.resetAllMocks();
  mocks.context = person(["notification.create", "notification.update"]);
  mocks.add.mockResolvedValue({ ok: true, value: true });
  mocks.edit.mockResolvedValue({ ok: true, value: {} });
  mocks.list.mockResolvedValue(refused(404));
});

describe("saving several versions at once", () => {
  it("creates a new one with what they share in the first version, and the rest one by one", async () => {
    expect(await saveTemplateAction(fresh(version("en"), version("es")))).toEqual({
      saved: ["en", "es"],
      failure: null,
      code: "luna_welcome",
    });
    expect(mocks.add.mock.calls.map(([, body]) => body as unknown)).toEqual([
      {
        code: "luna_welcome",
        language: "en",
        ...settings,
        subject: "Hi en",
        email_message: "Hello",
      },
      { code: "luna_welcome", language: "es", subject: "Hi es", email_message: "Hello" },
    ]);
    expect(mocks.revalidate).toHaveBeenCalledTimes(1);
  });

  it("never adds languages to a notification that already had that code", async () => {
    mocks.list.mockResolvedValue({ ok: true, value: [{ id: 1 }] });
    expect(await saveTemplateAction(fresh(version("en")))).toMatchObject({
      saved: [],
      failure: { language: null, state: { view: { reason: "code_exists", field: "code" } } },
    });
    // And when it cannot be known, it does not guess
    mocks.list.mockResolvedValue({ ok: false, error: { kind: "network" } });
    expect(await saveTemplateAction(fresh(version("en")))).toMatchObject({ saved: [] });
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it("names it from its subject when nobody did, with the next number when that name is taken", async () => {
    mocks.list
      .mockResolvedValueOnce({ ok: true, value: [{ id: 1 }] })
      .mockResolvedValueOnce(refused(404));
    const subject = { subject: "¡Tu pedido está listo!" };
    expect(
      await saveTemplateAction({
        ...fresh(version("es", null, subject), version("en")),
        code: null,
      }),
    ).toEqual({ saved: ["es", "en"], failure: null, code: "tu_pedido_esta_listo_2" });
    expect(mocks.list.mock.calls.map(([, code]) => code as string)).toEqual([
      "tu_pedido_esta_listo",
      "tu_pedido_esta_listo_2",
    ]);
    expect(mocks.add.mock.calls.map(([, body]) => (body as { code: string }).code)).toEqual([
      "tu_pedido_esta_listo_2",
      "tu_pedido_esta_listo_2",
    ]);
  });

  it("checks every version before writing the first one", async () => {
    expect(
      await saveTemplateAction(fresh(version("en"), version("es", null, { subject: " " }))),
    ).toEqual({
      saved: [],
      failure: { language: "es", state: { ok: false, fields: { subject: "required" } } },
    });
    expect(await saveTemplateAction({ ...fresh(version("en")), code: "" })).toMatchObject({
      failure: { language: null, state: { fields: { code: "required" } } },
    });
    expect(mocks.add).not.toHaveBeenCalled();
  });

  it("stops where one is refused and says which ones were saved", async () => {
    mocks.add
      .mockResolvedValueOnce({ ok: true, value: true })
      .mockResolvedValueOnce(refused(400, "invalid_language"));
    expect(
      await saveTemplateAction(fresh(version("en"), version("es"), version("ja"))),
    ).toMatchObject({
      saved: ["en"],
      failure: { language: "es", state: { view: { reason: "invalid_language" } } },
    });
    expect(mocks.add).toHaveBeenCalledTimes(2);
    expect(mocks.revalidate).toHaveBeenCalledTimes(1);
  });

  it("changes the ones that exist, writes the missing ones and what they share", async () => {
    await saveTemplateAction({
      ...fresh(version("en", "1"), version("es")),
      isNew: false,
      sharedId: "1",
    });
    expect(mocks.edit.mock.calls.map(([, id, body]) => [id, body] as unknown)).toEqual([
      ["1", settings],
      ["1", { subject: "Hi en", email_message: "Hello" }],
    ]);
    expect(mocks.add).toHaveBeenCalledTimes(1);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("needs the permission of each thing it does", async () => {
    mocks.context = person(["notification.update"]);
    expect(await saveTemplateAction(fresh(version("en")))).toMatchObject({
      failure: { state: { view: { kind: "forbidden" } } },
    });
    mocks.context = person(["notification.create"]);
    expect(
      await saveTemplateAction({ ...fresh(version("en", "1")), isNew: false, sharedId: "1" }),
    ).toMatchObject({ failure: { state: { view: { kind: "forbidden" } } } });
    expect(await saveTemplateAction("nothing")).toMatchObject({ saved: [] });
    expect(mocks.add).not.toHaveBeenCalled();
    expect(mocks.edit).not.toHaveBeenCalled();
  });
});
