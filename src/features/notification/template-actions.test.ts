import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  context: ((): Record<string, unknown> => ({}))(),
  request: vi.fn(),
  revalidate: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/features/auth/server", () => ({
  requireContext: () => Promise.resolve({ session: { at: "token" }, context: mocks.context }),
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

import { sendTestNotificationAction } from "./send-test";
import {
  deleteVersionAction,
  restoreVersionAction,
  saveTemplateSettingsAction,
  saveVersionAction,
} from "./template-actions";

const ALL = ["notification.create", "notification.update", "notification.delete"];
const texts = { subject: "Bienvenida", email_message: "Hola" };
const refused = (status: number, data: unknown) => ({
  ok: false,
  error: {
    kind: "http",
    status,
    message: "never shown",
    retryAfter: null,
    body: { data, info: "never shown" },
  },
});
const sent = () => mocks.request.mock.calls.map(([options]) => options as Record<string, unknown>);

beforeEach(() => {
  vi.clearAllMocks();
  mocks.context = { permissions: ALL };
  mocks.request.mockResolvedValue({ ok: true, value: { data: { id: 9, code: "WELCOME" } } });
});

describe("saveVersionAction", () => {
  it("writes a version that did not exist with the code and the language", async () => {
    await expect(
      saveVersionAction({ id: null, code: "WELCOME", language: "es" }, texts),
    ).resolves.toEqual({ ok: true });
    expect(sent()[0]).toMatchObject({
      method: "POST",
      path: "/Notification/add",
      body: { code: "WELCOME", language: "es", ...texts },
    });
    expect(mocks.revalidate).toHaveBeenCalledWith("/platform/notification", "layout");
  });

  it("edits only the texts of a version that exists", async () => {
    await saveVersionAction({ id: "9", code: "WELCOME", language: "es" }, { ...texts, type: "X" });
    expect(sent()[0]).toMatchObject({ method: "PUT", path: "/Notification/edit" });
    expect(sent()[0]?.body).toEqual(texts);
  });

  it("answers the wrong fields, and never sends them", async () => {
    await expect(
      saveVersionAction({ id: "9", code: "WELCOME", language: "es" }, { ...texts, subject: "" }),
    ).resolves.toEqual({ ok: false, fields: { subject: "required" } });
    expect(mocks.request).not.toHaveBeenCalled();
  });

  it("answers the code of a refusal, not the text of the backend", async () => {
    mocks.request.mockResolvedValue(refused(409, { reason: "version_exists" }));
    const result = await saveVersionAction({ id: null, code: "WELCOME", language: "es" }, texts);
    expect(result).toMatchObject({ ok: false, view: { reason: "version_exists" } });
    expect(JSON.stringify(result)).not.toContain("never shown");
  });

  it("asks for the permission of each case, and refuses an id that is not one", async () => {
    mocks.context = { permissions: ["notification.update"] };
    await expect(
      saveVersionAction({ id: null, code: "WELCOME", language: "es" }, texts),
    ).resolves.toMatchObject({ view: { kind: "forbidden" } });
    mocks.context = { permissions: ["notification.create"] };
    await expect(
      saveVersionAction({ id: "9", code: "WELCOME", language: "es" }, texts),
    ).resolves.toMatchObject({ view: { kind: "forbidden" } });
    await expect(
      saveVersionAction({ id: "../x", code: "WELCOME", language: "es" }, texts),
    ).resolves.toMatchObject({ view: { kind: "refused" } });
    expect(mocks.request).not.toHaveBeenCalled();
  });
});

describe("saveTemplateSettingsAction", () => {
  it("sends only what every version shares", async () => {
    await expect(
      saveTemplateSettingsAction("9", {
        type: "BILLING",
        email_template: null,
        required_send_email: true,
        subject: "no",
      }),
    ).resolves.toEqual({ ok: true });
    expect(sent()[0]?.body).toEqual({
      type: "BILLING",
      email_template: null,
      required_send_email: true,
    });
  });

  it("needs the permission and a value of its kind", async () => {
    await expect(
      saveTemplateSettingsAction("9", { required_send_email: "maybe" }),
    ).resolves.toMatchObject({ view: { kind: "refused" } });
    mocks.request.mockResolvedValue(refused(400, { reason: "invalid_type", field: "type" }));
    await expect(saveTemplateSettingsAction("9", { type: "X" })).resolves.toMatchObject({
      view: { reason: "invalid_type", field: "type" },
    });
    mocks.context = { permissions: [] };
    await expect(saveTemplateSettingsAction("9", { type: "X" })).resolves.toMatchObject({
      view: { kind: "forbidden" },
    });
  });
});

describe("a notice the platform sends by itself", () => {
  it("sends only its three texts, and says which data of the text it does not have", async () => {
    const three = { subject: "{plan}", email_message: "{plann}", notification_message: "" };
    mocks.request.mockResolvedValue(
      refused(400, {
        errors: [
          {
            field: "email_message",
            code: "invalid",
            params: { reason: "unknown_variable", variable: "{plann}", allowed: "plan, title" },
          },
        ],
      }),
    );
    await expect(
      saveVersionAction({ id: "9", code: "SUBSCRIPTION_ACTIVATED", language: "es" }, three),
    ).resolves.toMatchObject({
      view: {
        issues: [
          {
            field: "email_message",
            params: { reason: "unknown_variable", variable: "{plann}" },
          },
        ],
      },
    });
    expect(sent()[0]?.body).toEqual(three);
  });

  it("goes back to its original text, with the permission to edit", async () => {
    await expect(restoreVersionAction("9")).resolves.toEqual({ ok: true });
    expect(sent()[0]).toMatchObject({
      method: "POST",
      path: "/Notification/restore",
      query: { id: "9" },
    });
    expect(mocks.revalidate).toHaveBeenCalledWith("/platform/notification", "layout");
    await expect(restoreVersionAction("a/b")).resolves.toMatchObject({ view: { kind: "refused" } });
    mocks.request.mockResolvedValue(refused(400, { reason: "no_original_text" }));
    await expect(restoreVersionAction("9")).resolves.toMatchObject({
      view: { reason: "no_original_text" },
    });
    mocks.context = { permissions: ["notification.create"] };
    await expect(restoreVersionAction("9")).resolves.toMatchObject({ view: { kind: "forbidden" } });
  });
});

describe("deleteVersionAction", () => {
  it("deletes one version and leaves the next screen to the page", async () => {
    await expect(deleteVersionAction("9")).resolves.toEqual({ ok: true });
    expect(sent()[0]).toMatchObject({ method: "DELETE", path: "/Notification/delete" });
    expect(mocks.revalidate).not.toHaveBeenCalled();
  });

  it("refuses without the permission, with a bad id, and when the backend says no", async () => {
    await expect(deleteVersionAction("a/b")).resolves.toMatchObject({ view: { kind: "refused" } });
    mocks.request.mockResolvedValue(refused(400, { reason: "system_notification" }));
    await expect(deleteVersionAction("9")).resolves.toMatchObject({
      view: { reason: "system_notification" },
    });
    mocks.context = { permissions: [] };
    await expect(deleteVersionAction("9")).resolves.toMatchObject({ view: { kind: "forbidden" } });
  });
});

describe("sendTestNotificationAction", () => {
  const read = (language: string | null) => ({
    ok: true,
    value: { data: { code: "WELCOME", language } },
  });

  it("sends the version that is on the screen, with its language", async () => {
    mocks.request
      .mockResolvedValueOnce(read("ja"))
      .mockResolvedValueOnce({ ok: true, value: { data: { channels: ["email", "in_app"] } } });
    await expect(sendTestNotificationAction("9")).resolves.toEqual({
      ok: true,
      channels: ["email", "in_app"],
    });
    expect(sent()[1]?.path).toBe("/Notification/send_test");
    expect(sent()[1]?.body).toEqual({ code: "WELCOME", language: "ja" });
  });

  it("says why nothing was sent", async () => {
    mocks.request.mockResolvedValueOnce(read(null)).mockResolvedValueOnce(refused(404, null));
    await expect(sendTestNotificationAction("9")).resolves.toEqual({
      ok: false,
      error: "notFound",
    });
    expect(sent()[1]?.body).toEqual({ code: "WELCOME" });
    mocks.request.mockResolvedValueOnce(read("en")).mockResolvedValueOnce(refused(429, null));
    await expect(sendTestNotificationAction("9")).resolves.toMatchObject({ error: "rateLimited" });
    mocks.context = { permissions: [] };
    await expect(sendTestNotificationAction("9")).resolves.toMatchObject({ error: "forbidden" });
  });
});
