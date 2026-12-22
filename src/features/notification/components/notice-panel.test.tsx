// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { NoticeState } from "../notice-rules";
import type { TemplateVersion, TemplateView } from "../versions";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  restore: vi.fn(),
  test: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}));
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
vi.mock("../template-actions", () => ({
  saveVersionAction: mocks.save,
  restoreVersionAction: mocks.restore,
  saveTemplateSettingsAction: vi.fn(),
  deleteVersionAction: vi.fn(),
}));
vi.mock("../send-test", () => ({ sendTestNotificationAction: mocks.test }));

import { TemplateEditor } from "./template-editor";

const variables = [
  { name: "plan", example: "Pro" },
  { name: "title", example: "Your Pro plan is active" },
  { name: "details", example: "Your Pro plan is active from today." },
  { name: "short", example: "Pro is active" },
];
const version = (
  id: string,
  language: string,
  notice: Partial<NoticeState> = {},
  subject = "{title}",
): TemplateVersion => ({
  id,
  language,
  texts: {
    subject,
    emailMessage: "{details}",
    notificationMessage: "{short}",
    actionText: "",
    actionUrl: "",
    anotherMessage: "",
    fromMessagesFile: false,
  },
  notice: { customized: false, editable: true, variables, ...notice },
});

function show(
  versions: TemplateView["versions"],
  options: { languages?: string[]; locale?: "en" | "es" } = {},
) {
  return renderIntl(
    <TemplateEditor
      id={versions[0].id}
      template={{
        code: "SUBSCRIPTION_ACTIVATED",
        isSystem: true,
        isNotice: true,
        settings: { type: "BILLING", emailTemplate: null, sendEmail: true },
        versions,
      }}
      languages={options.languages ?? ["en", "es"]}
      types={["BILLING"]}
      designs={[]}
      can={{ create: true, delete: true }}
    />,
    { locale: options.locale ?? "en" },
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.save.mockResolvedValue({ ok: true });
  mocks.restore.mockResolvedValue({ ok: true });
  mocks.test.mockResolvedValue({ ok: true, channels: ["email"] });
});

describe("a notice the platform sends by itself", () => {
  it("shows only its three texts and how they read, with nothing to create, delete or set", () => {
    show([version("1", "en"), version("2", "es")]);
    expect(
      screen.getAllByRole("textbox").map((field) => (field as HTMLInputElement).value),
    ).toEqual(["{title}", "{details}", "{short}"]);
    const sample = screen.getByTestId("notice-sample");
    expect(sample).toHaveTextContent("Your Pro plan is active");
    expect(sample).toHaveTextContent("Your Pro plan is active from today.");
    expect(sample).toHaveTextContent("Pro is active");
    expect(screen.getByText(/People get the original text/)).toBeInTheDocument();
    expect(screen.getByText("The test uses sample data.")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Delete this version" })).toBeNull();
    expect(screen.queryByTestId("template-settings")).toBeNull();
    expect(screen.queryByRole("button", { name: "Back to the original text" })).toBeNull();
  });

  it("puts a piece of data where the person is writing, and saves only the three texts", async () => {
    const { user } = show([version("1", "en"), version("2", "es")]);
    const subject = screen.getByLabelText("Subject");
    await user.clear(subject);
    await user.type(subject, "Welcome! is yours");
    await user.keyboard("{ArrowLeft>9/}");
    await user.click(screen.getByRole("button", { name: "Add {plan}" }));
    expect(subject).toHaveValue("Welcome!{plan} is yours");
    expect(screen.getByTestId("notice-sample")).toHaveTextContent("Welcome!Pro is yours");
    expect(screen.getByRole("button", { name: "Send me a test" })).toBeDisabled();
    await user.click(screen.getByRole("button", { name: "Save this version" }));
    await waitFor(() => {
      expect(mocks.save).toHaveBeenCalledWith(
        { id: "1", code: "SUBSCRIPTION_ACTIVATED", language: "en" },
        {
          subject: "Welcome!{plan} is yours",
          email_message: "{details}",
          notification_message: "{short}",
        },
      );
    });
  });

  it("follows the cursor when a text arrives at once, with no key pressed (paste, dictation, autofill)", async () => {
    const { user } = show([version("1", "en")], { languages: ["en"] });
    const subject = screen.getByLabelText<HTMLInputElement>("Subject");
    fireEvent.focus(subject);
    fireEvent.change(subject, { target: { value: "Welcome to " } });
    await user.click(screen.getByRole("button", { name: "Add {plan}" }));
    expect(subject).toHaveValue("Welcome to {plan}");
  });

  it("adds it at the end of the message when nobody was writing", async () => {
    const { user } = show([version("1", "en")], { languages: ["en"] });
    expect(screen.queryByRole("tab")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Add {plan}" }));
    expect(screen.getByLabelText("Email message")).toHaveValue("{details}{plan}");
  });

  it("says under the field which data does not exist", async () => {
    mocks.save.mockResolvedValue({
      ok: false,
      view: {
        kind: "refused",
        issues: [
          {
            field: "subject",
            code: "invalid",
            params: { reason: "unknown_variable", variable: "{plann}", allowed: "plan" },
          },
        ],
      },
    });
    const { user } = show([version("1", "en"), version("2", "es")]);
    await user.type(screen.getByLabelText("Subject"), "!");
    await user.click(screen.getByRole("button", { name: "Save this version" }));
    expect(
      await screen.findByText("This notice has no {plann}. Use only the data in the list."),
    ).toBeInTheDocument();
  });

  it("says that the text is yours, and takes back the original one after asking", async () => {
    const { user } = show(
      [version("2", "es", { customized: true }, "¡{plan} ya es tuyo!"), version("1", "en")],
      { locale: "es" },
    );
    expect(screen.getByTestId("notice-customized")).toHaveTextContent("Texto cambiado por ti");
    expect(screen.getByRole("tab", { name: /Español/ })).toHaveTextContent("Español (tuyo)");
    await user.click(screen.getByRole("button", { name: "Volver al texto original" }));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("Tu texto en este idioma se pierde.");
    expect(mocks.restore).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Usar el texto original" }));
    await waitFor(() => {
      expect(mocks.router.refresh).toHaveBeenCalled();
    });
    expect(mocks.restore).toHaveBeenCalledWith("2");
  });

  it("has no form when its text comes from the code, and says why", () => {
    show([version("1", "en", { editable: false, variables: [] }, "Order shipped")]);
    expect(screen.getByText(/comes from the code of your project/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: "Save this version" })).toBeNull();
    expect(screen.getByTestId("notice-sample")).toHaveTextContent("Order shipped");
  });
});
