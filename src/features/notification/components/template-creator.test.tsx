// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { AiField, AiOffer } from "@/features/ai-complete/rules";
import type { TemplateView, VersionTexts } from "../versions";

const mocks = vi.hoisted(() => ({
  save: vi.fn(),
  ask: vi.fn(),
  version: vi.fn(),
  router: { push: vi.fn(), replace: vi.fn(), refresh: vi.fn() },
}));
vi.mock("next/navigation", () => ({
  useRouter: () => mocks.router,
  usePathname: () => "/platform/notification/new",
}));
vi.mock("../template-save", () => ({ saveTemplateAction: mocks.save }));
vi.mock("../template-actions", () => ({
  saveVersionAction: mocks.version,
  saveTemplateSettingsAction: vi.fn(),
  deleteVersionAction: vi.fn(),
  restoreVersionAction: vi.fn(),
}));
vi.mock("../send-test", () => ({ sendTestNotificationAction: vi.fn() }));
vi.mock("@/features/ai-complete/actions/complete", () => ({ completeFormAction: mocks.ask }));

import { TemplateCreator } from "./template-creator";
import { TemplateEditor } from "./template-editor";

const text = (name: string, type: AiField["type"] = "text"): AiField => ({
  name,
  type,
  translatable: true,
  options: [],
  maxLength: 800,
});
const OFFER: AiOffer = {
  kind: "on",
  paid: true,
  form: {
    key: "notification.template",
    charged: true,
    languages: ["en", "es"],
    fields: [
      text("subject"),
      text("notification_message"),
      text("email_message"),
      text("action_text"),
      { ...text("type", "choice"), translatable: false, options: ["GENERAL", "BILLING"] },
      { ...text("required_send_email", "boolean"), translatable: false },
    ],
  },
};
const PROPOSAL = {
  subject: { en: "Welcome to Panadería Luna", es: "Bienvenida a Panadería Luna" },
  email_message: { en: "Bread is 10% off.", es: "El pan tiene 10 % de descuento." },
  required_send_email: true,
};

const press = (name: string | RegExp) => screen.getByRole("button", { name });
const box = (name: string) => screen.getByRole<HTMLInputElement>("textbox", { name });
const tab = (name: RegExp) => screen.getByRole("tab", { name });
type User = ReturnType<typeof renderIntl>["user"];
async function propose(user: User) {
  await user.click(press("Complete with AI"));
  await user.type(box("Describe what you need"), "Welcome them");
  await user.click(press("Write a proposal"));
  await screen.findByTestId("ai-complete-ready");
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.save.mockResolvedValue({ saved: ["en"], failure: null });
  mocks.ask.mockResolvedValue({ ok: true, proposal: PROPOSAL, credits: 3 });
});

describe("a new notification", () => {
  const show = (offer: AiOffer = OFFER, languages: [string, ...string[]] = ["en", "es"]) =>
    renderIntl(
      <TemplateCreator
        languages={languages}
        types={["GENERAL", "BILLING"]}
        designs={["welcome"]}
        offer={offer}
      />,
    );

  it("is written in every language at once, and only what is written is sent", async () => {
    const { user } = show(null);
    expect(screen.queryByTestId("ai-complete")).toBeNull();
    expect(tab(/English/)).toHaveTextContent("(required)");
    expect(tab(/Español/)).toHaveTextContent("(optional)");
    // Nobody writes a code: it comes from the subject, and only who programs the project looks at it
    expect(screen.getByLabelText("Name in the code")).not.toBeVisible();
    await user.type(box("Subject"), " Welcome ");
    await user.type(box("Email message"), "Hello");
    await user.click(press("Create"));
    expect(mocks.save).toHaveBeenCalledWith({
      isNew: true,
      code: null,
      sharedId: null,
      settings: { type: "GENERAL", email_template: null, required_send_email: false },
      versions: [
        {
          id: null,
          language: "en",
          texts: expect.objectContaining({ subject: "Welcome", email_message: "Hello" }) as unknown,
        },
      ],
    });
    await waitFor(() => {
      expect(mocks.router.push).toHaveBeenCalledWith("/platform/notification");
    });
  });

  it("takes what the AI suggests for every language, and creates nothing until it is decided", async () => {
    const { user } = show();
    await propose(user);
    // The type and the switch nobody touched are not told to the AI as decided
    expect(mocks.ask).toHaveBeenCalledWith(
      "notification.template",
      "Welcome them",
      expect.not.objectContaining({ type: "GENERAL" }),
    );
    expect(box("Subject")).toHaveValue("Welcome to Panadería Luna");
    expect(tab(/Español/)).toHaveTextContent("(Suggested by the AI)");
    expect(screen.getByRole("switch", { name: "Also send by email" })).toBeChecked();
    expect(press("Create")).toBeDisabled();

    await user.click(press("Accept all"));
    await user.click(press("Create"));
    const sent = mocks.save.mock.calls[0]?.[0] as {
      settings: unknown;
      versions: { language: string; texts: Record<string, unknown> }[];
    };
    expect(sent.settings).toMatchObject({ required_send_email: true });
    expect(sent.versions.map(({ language, texts }) => [language, texts.subject])).toEqual([
      ["en", "Welcome to Panadería Luna"],
      ["es", "Bienvenida a Panadería Luna"],
    ]);
  });

  it("opens the language that was refused, and goes on with the rest", async () => {
    mocks.save.mockResolvedValueOnce({
      saved: ["en"],
      code: "welcome_to_panaderia_luna",
      failure: { language: "es", state: { ok: false, fields: { email_message: "required" } } },
    });
    const { user } = show();
    await propose(user);
    await user.click(press("Accept all"));
    await user.click(press("Create"));
    expect(await screen.findByText(/Saved: English/)).toBeInTheDocument();
    expect(tab(/Español/)).toHaveAttribute("aria-selected", "true");
    expect(box("Email message")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByLabelText("Name in the code")).toBeDisabled();
    await waitFor(() => {
      expect(press("Save the rest")).toBeEnabled();
    });
    await user.click(press("Save the rest"));
    expect(mocks.save).toHaveBeenLastCalledWith(
      expect.objectContaining({
        isNew: false,
        // The same notification, not another one with the next name
        code: "welcome_to_panaderia_luna",
        settings: null,
        versions: [expect.objectContaining({ language: "es" })],
      }),
    );
  });

  it("says under the code that it is taken", async () => {
    mocks.save.mockResolvedValue({
      saved: [],
      failure: {
        language: null,
        state: { ok: false, view: { kind: "refused", reason: "code_exists", field: "code" } },
      },
    });
    const { user } = show(OFFER, ["en"]);
    expect(screen.queryByRole("tab")).toBeNull();
    await user.click(press("Create"));
    expect(
      await screen.findByText(/There is already a notification with this code/),
    ).toBeInTheDocument();
    expect(mocks.router.push).not.toHaveBeenCalled();
  });
});

describe("the editor with the AI", () => {
  const texts = (over: Partial<VersionTexts>): VersionTexts => ({
    subject: "",
    emailMessage: "",
    notificationMessage: "",
    actionText: "",
    actionUrl: "https://example.com/start",
    anotherMessage: "",
    fromMessagesFile: false,
    ...over,
  });
  const template: TemplateView = {
    code: "WELCOME",
    isSystem: false,
    isNotice: false,
    settings: { type: "GENERAL", emailTemplate: null, sendEmail: true },
    versions: [
      {
        id: "1",
        language: "en",
        texts: texts({ subject: "Welcome", emailMessage: "Hello" }),
        notice: null,
      },
    ],
  };
  const show = () =>
    renderIntl(
      <TemplateEditor
        id="1"
        template={template}
        languages={["en", "es"]}
        types={["GENERAL", "BILLING"]}
        designs={[]}
        can={{ create: true, delete: true }}
        offer={OFFER}
      />,
    );

  it("suggests over what is saved and writes the language that was missing, then saves everything together", async () => {
    const { user } = show();
    await propose(user);
    expect(box("Subject")).toHaveValue("Welcome to Panadería Luna");
    expect(press("Save this version")).toBeDisabled();
    // Already so in the form: it is not a suggestion
    expect(
      screen.queryByRole("group", { name: "Suggested by the AI: Also send by email" }),
    ).toBeNull();

    await user.click(press("Review field by field"));
    const dialog = within(screen.getByRole("dialog"));
    expect(dialog.getByText("Now it says: Welcome")).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await user.click(press("Accept all"));

    await user.click(tab(/Español/));
    expect(box("Subject")).toHaveValue("Bienvenida a Panadería Luna");
    expect(box("Button link")).toHaveValue("https://example.com/start");
    expect(screen.getByText("2 changes are not saved yet")).toBeInTheDocument();
    mocks.save.mockResolvedValue({ saved: ["en", "es"], failure: null });
    await user.click(press("Save everything"));
    expect(mocks.save).toHaveBeenCalledWith(
      expect.objectContaining({
        isNew: false,
        sharedId: "1",
        settings: null,
        versions: [
          expect.objectContaining({ id: "1", language: "en" }),
          expect.objectContaining({ id: null, language: "es" }),
        ],
      }),
    );
    expect(mocks.version).not.toHaveBeenCalled();
  });

  it("shows in its tab why one was refused", async () => {
    const { user } = show();
    await propose(user);
    await user.click(press("Accept all"));
    mocks.save.mockResolvedValue({
      saved: ["en"],
      failure: {
        language: "es",
        state: { ok: false, view: { kind: "refused", reason: "invalid_language" } },
      },
    });
    await user.click(press("Save everything"));
    expect(await screen.findByText(/That language is not active/)).toBeInTheDocument();
    expect(tab(/Español/)).toHaveAttribute("aria-selected", "true");
  });

  it("goes back to what it was when the suggestions are discarded", async () => {
    const { user } = show();
    await propose(user);
    await user.click(press("Discard"));
    expect(box("Subject")).toHaveValue("Welcome");
    await user.click(tab(/Español/));
    expect(screen.getByTestId("version-missing")).toBeInTheDocument();
  });
});
