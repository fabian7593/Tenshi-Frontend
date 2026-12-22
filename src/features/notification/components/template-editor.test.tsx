// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { TemplateVersion, TemplateView, VersionTexts } from "../versions";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  settings: vi.fn(),
  remove: vi.fn(),
  test: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}));
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
vi.mock("../template-actions", () => ({
  saveVersionAction: mocks.save,
  saveTemplateSettingsAction: mocks.settings,
  deleteVersionAction: mocks.remove,
  restoreVersionAction: vi.fn(),
}));
vi.mock("../send-test", () => ({ sendTestNotificationAction: mocks.test }));

import { TemplateEditor } from "./template-editor";

const texts = (values: Partial<VersionTexts> = {}): VersionTexts => ({
  subject: "Welcome",
  emailMessage: "Hello",
  notificationMessage: "",
  actionText: "",
  actionUrl: "",
  anotherMessage: "",
  fromMessagesFile: false,
  ...values,
});
const english: TemplateVersion = { id: "1", language: "en", texts: texts(), notice: null };
const japanese: TemplateVersion = {
  id: "7",
  language: "ja",
  texts: texts({ subject: "ようこそ", emailMessage: "こんにちは" }),
  notice: null,
};

const template = (values: Partial<TemplateView> = {}): TemplateView => ({
  code: "WELCOME",
  isSystem: false,
  isNotice: false,
  settings: { type: "GENERAL", emailTemplate: null, sendEmail: true },
  versions: [english, japanese],
  ...values,
});

function show(
  values: Partial<TemplateView> = {},
  options: {
    id?: string;
    can?: { create: boolean; delete: boolean };
    locale?: "en" | "es" | "ja";
  } = {},
) {
  return renderIntl(
    <TemplateEditor
      id={options.id ?? "1"}
      template={template(values)}
      languages={["en", "es", "ja"]}
      types={["GENERAL", "BILLING"]}
      designs={["welcome"]}
      can={options.can ?? { create: true, delete: true }}
    />,
    { locale: options.locale ?? "en" },
  );
}
const tab = (name: RegExp) => screen.getByRole("tab", { name });
/** Saves the version. The button is off until the save before it ends, a moment after its error shows: it is waited for. */
async function saveVersion(user: ReturnType<typeof show>["user"]) {
  const button = screen.getByRole("button", { name: "Save this version" });
  await waitFor(() => {
    expect(button).toBeEnabled();
  });
  await user.click(button);
}

beforeEach(() => {
  vi.clearAllMocks();
  for (const action of [mocks.save, mocks.settings, mocks.remove])
    action.mockResolvedValue({ ok: true });
  mocks.test.mockResolvedValue({ ok: true, channels: ["email"] });
});

describe("the tabs", () => {
  it("are the active languages in their own names, and say which one is not translated", () => {
    show({}, { id: "7" });
    expect(screen.getAllByRole("tab").map((item) => item.textContent)).toEqual([
      "English",
      "Español (not translated)",
      "日本語",
    ]);
    expect(tab(/日本語/)).toHaveAttribute("aria-selected", "true");
    expect(screen.getByLabelText("Subject")).toHaveValue("ようこそ");
  });

  it("without a version, says what people get and starts from the default one", async () => {
    const { user } = show({}, { locale: "es", id: "7" });
    await user.click(tab(/Español/));
    expect(
      screen.getByText("Sin traducir: quien use este idioma recibe la versión en English."),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Escribir esta versión" }));
    const subject = screen.getByLabelText("Asunto");
    expect(subject).toHaveValue("Welcome");
    expect(subject).toHaveAttribute("lang", "es");
    expect(screen.queryByRole("button", { name: "Enviarme una de prueba" })).toBeNull();
    await user.clear(subject);
    // Pasted, not typed: letter by letter, this test ran out of time when the whole suite runs at once
    await user.paste(" Bienvenida ");
    await user.click(screen.getByRole("button", { name: "Guardar esta versión" }));
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { id: null, code: "WELCOME", language: "es" },
        expect.objectContaining({ subject: "Bienvenida", email_message: "Hello" }),
      );
    });
  });

  it("does not offer to write a version without the permission to create", async () => {
    const { user } = show({}, { can: { create: false, delete: false } });
    expect(screen.queryByRole("button", { name: "Delete this version" })).toBeNull();
    await user.click(tab(/Español/));
    expect(screen.getByTestId("version-missing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Write this version" })).toBeNull();
  });

  it("keeps what was written when the person looks at another language", async () => {
    const { user } = show();
    await user.type(screen.getByLabelText("Subject"), "!");
    await user.click(tab(/日本語/));
    expect(tab(/English/)).toHaveTextContent("English (not saved)");
    await user.click(tab(/English/));
    expect(screen.getByLabelText("Subject")).toHaveValue("Welcome!");
  });
});

describe("a version", () => {
  it("saves its own texts, and the test waits for the save", async () => {
    const { user } = show();
    const save = screen.getByRole("button", { name: "Save this version" });
    const test = screen.getByRole("button", { name: "Send me a test" });
    expect(save).toBeDisabled();
    expect(test).toBeEnabled();
    await user.type(screen.getByLabelText("Subject"), "!");
    expect(test).toBeDisabled();
    expect(screen.getByText("Save first: the test sends what is saved.")).toBeInTheDocument();
    await user.click(save);
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { id: "1", code: "WELCOME", language: "en" },
        expect.objectContaining({ subject: "Welcome!" }),
      );
    });
  });

  it("sends the test of the open tab", async () => {
    const { user } = show();
    await user.click(tab(/日本語/));
    await user.click(screen.getByRole("button", { name: "Send me a test" }));
    await waitFor(() => {
      expect(mocks.test).toHaveBeenCalledWith("7");
    });
  });

  it("shows a wrong field under it, and what is about the whole version on top", async () => {
    mocks.save.mockResolvedValueOnce({ ok: false, fields: { subject: "required" } });
    const { user } = show();
    await user.clear(screen.getByLabelText("Subject"));
    await saveVersion(user);
    expect(await screen.findByText("This field is required.")).toBeInTheDocument();
    expect(screen.getByLabelText("Subject")).toHaveAttribute("aria-invalid", "true");

    mocks.save.mockResolvedValueOnce({
      ok: false,
      view: { kind: "refused", reason: "version_exists", field: "language" },
    });
    await saveVersion(user);
    expect(
      await screen.findByText("There is already a notification with this code in that language."),
    ).toBeInTheDocument();

    mocks.save.mockResolvedValueOnce({
      ok: false,
      view: { kind: "refused", issues: [{ field: "subject", code: "required" }] },
    });
    await saveVersion(user);
    expect(await screen.findByText(/Subject.*required/i)).toBeInTheDocument();

    mocks.save.mockResolvedValueOnce({ ok: false, view: { kind: "notFound" } });
    await saveVersion(user);
    expect(await screen.findByText("This record no longer exists.")).toBeInTheDocument();
  });

  it("is deleted alone: the dialog says what its people get, and the address moves on", async () => {
    const { user } = show();
    await user.click(screen.getByRole("button", { name: "Delete this version" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Delete this version? (English)");
    expect(dialog).toHaveTextContent("People who use it will get the version in 日本語.");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(mocks.router.replace).toHaveBeenCalledWith("/platform/notification/7/edit");
    });
    expect(mocks.remove).toHaveBeenCalledWith("1");
    expect(mocks.router.push).not.toHaveBeenCalled();
  });

  it("the last one deletes the notification: the dialog warns and the list opens", async () => {
    const { user } = show({ versions: [english] });
    await user.click(screen.getByRole("button", { name: "Delete this version" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Delete the whole notification?");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(mocks.router.push).toHaveBeenCalledWith("/platform/notification");
    });
  });

  it("stays when the backend refuses, with the reason in the dialog", async () => {
    mocks.remove.mockResolvedValue({
      ok: false,
      view: { kind: "refused", reason: "system_notification" },
    });
    const { user } = show({ isSystem: true });
    await user.click(screen.getByRole("button", { name: "Delete this version" }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: "Delete" }));
    expect(
      await within(dialog).findByText("A system notification keeps at least one version."),
    ).toBeInTheDocument();
    expect(mocks.router.replace).not.toHaveBeenCalled();
  });

  it("of a system notification with only one, cannot be deleted", () => {
    show({ isSystem: true, versions: [english] });
    expect(screen.queryByRole("button", { name: "Delete this version" })).toBeNull();
  });

  it("keeps under More options what is for who writes the code", async () => {
    const { user } = show();
    expect(screen.getByLabelText("Text for your own screens")).not.toBeVisible();
    await user.click(screen.getAllByText("More options")[0] as HTMLElement);
    await user.click(
      await screen.findByRole("switch", { name: "Take the texts from the code of the project" }),
    );
    expect(tab(/English/)).toHaveTextContent("not saved");
    expect(screen.getByLabelText("Text for your own screens")).toBeVisible();
  });
});

describe("what every version shares", () => {
  it("is shown once, outside the tabs, and saves apart", async () => {
    const { user } = show({ settings: { type: "OLD", emailTemplate: "gone", sendEmail: false } });
    const card = screen.getByTestId("template-settings");
    expect(card).toHaveTextContent("It is the same in every language.");
    // A saved value the backend no longer offers stays chosen
    expect(within(card).getByRole("combobox", { name: "What it is about" })).toHaveTextContent(
      "Old",
    );
    await user.click(within(card).getByText("More options"));
    expect(within(card).getByRole("combobox", { name: "Design of the email" })).toHaveTextContent(
      "Gone",
    );
    const save = within(card).getByRole("button", { name: "Save" });
    expect(save).toBeDisabled();
    await user.click(within(card).getByRole("switch", { name: "Also send by email" }));
    await user.click(save);
    await waitFor(() => {
      expect(mocks.settings).toHaveBeenCalledWith("1", {
        type: "OLD",
        email_template: "gone",
        required_send_email: true,
      });
    });
  });

  it("says in the field why it was refused", async () => {
    mocks.settings.mockResolvedValue({
      ok: false,
      view: { kind: "refused", reason: "invalid_type", field: "type" },
    });
    const { user } = show();
    const card = screen.getByTestId("template-settings");
    await user.click(within(card).getByText("More options"));
    expect(within(card).getByRole("combobox", { name: "Design of the email" })).toHaveTextContent(
      "The default design",
    );
    await user.click(within(card).getByRole("switch", { name: "Also send by email" }));
    await user.click(within(card).getByRole("button", { name: "Save" }));
    expect(await within(card).findByText(/This type is not in the list/)).toBeInTheDocument();
  });
});
