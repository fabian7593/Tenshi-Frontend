// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { PasswordForm } from "./password-form";
import { PrivacyPanel } from "./privacy-panel";
import { ProfileForm } from "./profile-form";
import { SessionsList } from "./sessions-list";
import { TwoFactorPanel } from "./two-factor-panel";

const actions = vi.hoisted(() => ({
  profile: vi.fn(),
  password: vi.fn(),
  closeSession: vi.fn(),
  closeOthers: vi.fn(),
  deleteAccount: vi.fn(),
  consent: vi.fn(),
  disable: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/account",
}));
vi.mock("../actions/profile", () => ({
  saveProfileAction: actions.profile,
  changePasswordAction: actions.password,
}));
vi.mock("../actions/sessions", () => ({
  closeSessionAction: actions.closeSession,
  closeOtherSessionsAction: actions.closeOthers,
}));
vi.mock("../actions/privacy", () => ({
  deleteAccountAction: actions.deleteAccount,
  setConsentAction: actions.consent,
  linkIdentityAction: vi.fn(),
  unlinkIdentityAction: vi.fn(),
}));
vi.mock("../actions/security", () => ({
  startTwoFactorAction: vi.fn(),
  confirmTwoFactorAction: vi.fn(),
  disableTwoFactorAction: actions.disable,
}));

const profile = {
  firstName: "Ana",
  lastName: "Rojas",
  email: "ana@example.com",
  userName: "ana",
  phone: "",
  language: "en",
  avatarUrl: "",
  pendingEmail: "",
  emailStatus: "ok",
  newsEmails: true,
};

describe("ProfileForm and PasswordForm", () => {
  it("edits the profile for any role, with email and user name shown but not editable", () => {
    renderIntl(<ProfileForm profile={profile} locales={["en", "es"]} />);
    expect(screen.getByLabelText("First name")).toHaveValue("Ana");
    expect(screen.getByLabelText("First name")).not.toHaveAttribute("readonly");
    expect(screen.getByLabelText("Email")).toHaveAttribute("readonly");
    expect(screen.getByLabelText("User name")).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(screen.queryByText(/cannot edit the profile/)).not.toBeInTheDocument();
  });

  it("saves the five fields and shows the refusal of the backend", async () => {
    actions.profile.mockResolvedValue({ fields: { avatarUrl: "invalidUrl" } });
    const { user } = renderIntl(<ProfileForm profile={profile} locales={["en", "es"]} />);
    await user.type(screen.getByLabelText("Phone"), "88887777");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const data = actions.profile.mock.calls[0]?.[1] as FormData;
    expect(data.get("phone")).toBe("+50688887777");
    expect(data.get("language")).toBe("en");
    expect(data.has("bio")).toBe(false);
    expect(await screen.findByText(/^Enter a link that starts with https/)).toBeInTheDocument();
  });

  it("shows the checklist, the current password and the backend's own refusal", async () => {
    actions.password.mockResolvedValue({
      error: "backend",
      backend: { kind: "refused", reason: "invalid" },
    });
    const { user } = renderIntl(<PasswordForm />);
    await user.type(screen.getByLabelText("Current password", { selector: "input" }), "Old1!aaaa");
    await user.type(screen.getByLabelText("New password", { selector: "input" }), "Abcdef1!");
    expect(screen.getByText("A number").closest("li")).toHaveAttribute("data-met", "true");
    await user.click(screen.getByRole("button", { name: "Change the password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Check what you typed and try again.",
    );
    const data = actions.password.mock.calls[0]?.[1] as FormData;
    expect(data.get("currentPassword")).toBe("Old1!aaaa");
  });

  it("says a wrong current password beside that field, and that the other sessions closed", async () => {
    actions.password.mockResolvedValueOnce({ fields: { currentPassword: "wrongPassword" } });
    const { user } = renderIntl(<PasswordForm />);
    await user.type(screen.getByLabelText("Current password", { selector: "input" }), "nope");
    await user.type(screen.getByLabelText("New password", { selector: "input" }), "Abcdef1!x");
    await user.click(screen.getByRole("button", { name: "Change the password" }));
    expect(await screen.findByText("The current password is not correct.")).toBeInTheDocument();
    actions.password.mockResolvedValueOnce({ ok: true });
    await user.click(screen.getByRole("button", { name: "Change the password" }));
    expect(await screen.findByText(/other sessions were closed/)).toBeInTheDocument();
  });
});
describe("TwoFactorPanel", () => {
  it("offers to turn it on when it is off", () => {
    renderIntl(
      <TwoFactorPanel status={{ enabled: false, requiredByRole: true, recoveryCodesLeft: 0 }} />,
    );
    expect(screen.getByText("Off")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Turn on" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("requires two-factor");
  });

  it("turns off only with the password and a code", async () => {
    actions.disable.mockResolvedValue({ fields: { code: "required" } });
    const { user } = renderIntl(
      <TwoFactorPanel status={{ enabled: true, requiredByRole: false, recoveryCodesLeft: 7 }} />,
    );
    expect(screen.getByText("7 recovery codes left")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Turn off" }));
    const dialog = screen.getByRole("dialog", { name: "Turn off two-factor authentication?" });
    expect(within(dialog).getByLabelText("Password", { selector: "input" })).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Turn off" }));
    expect(actions.disable).toHaveBeenCalled();
  });
});

describe("SessionsList", () => {
  const rows = [
    {
      id: "a",
      method: "password",
      provider: null,
      ip: "::1",
      userAgent: "Chrome",
      startedAt: "2026-12-01T00:00:00Z",
      lastActivityAt: "2026-12-01T00:10:00Z",
      current: true,
    },
    {
      id: "b",
      method: "password",
      provider: null,
      ip: "10.0.0.2",
      userAgent: "Firefox",
      startedAt: "2026-11-30T00:00:00Z",
      lastActivityAt: "2026-11-30T01:00:00Z",
      current: false,
    },
  ];

  it("marks the current session and closes another one after a confirmation", async () => {
    actions.closeSession.mockResolvedValue({ ok: true });
    const { user } = renderIntl(<SessionsList rows={rows} />);
    const items = screen.getAllByRole("listitem");
    expect(within(items[0] as HTMLElement).getByText("This session")).toBeInTheDocument();
    expect(within(items[0] as HTMLElement).queryByRole("button")).not.toBeInTheDocument();
    await user.click(within(items[1] as HTMLElement).getByRole("button", { name: "Close" }));
    const dialog = screen.getByRole("dialog", { name: "Close this session?" });
    await user.click(within(dialog).getByRole("button", { name: "Close session" }));
    expect(actions.closeSession).toHaveBeenCalledWith("b");
  });

  it("closes every other session", async () => {
    actions.closeOthers.mockResolvedValue({ ok: true });
    const { user } = renderIntl(<SessionsList rows={rows} />);
    await user.click(screen.getByRole("button", { name: "Close all the others" }));
    await user.click(
      within(screen.getByRole("dialog")).getByRole("button", { name: "Close session" }),
    );
    expect(actions.closeOthers).toHaveBeenCalled();
  });
});

describe("PrivacyPanel", () => {
  it("exports with a link, lists the consents as switches and asks for the typed email before deleting", async () => {
    actions.consent.mockResolvedValue({ ok: true });
    actions.deleteAccount.mockResolvedValue({
      error: "backend",
      backend: { kind: "refused", reason: "last_super_admin" },
    });
    const { user } = renderIntl(
      <PrivacyPanel
        consents={[{ type: "marketing", active: true, grantedAt: null }]}
        email="ana@example.com"
        twoFactor
      />,
    );
    expect(screen.getByRole("link", { name: "Download my data" })).toHaveAttribute(
      "href",
      // It says who the page was drawn for: another person in another tab does not get this file
      expect.stringMatching(/^\/account\/privacy\/export\?drawn_for=/),
    );
    expect(screen.getByRole("switch", { name: "News and offers" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("switch", { name: "Terms of use" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    await user.click(screen.getByRole("switch", { name: "Terms of use" }));
    expect(actions.consent).toHaveBeenCalledWith({ type: "terms", granted: true });

    await user.click(screen.getByRole("button", { name: "Delete my account" }));
    const dialog = screen.getByRole("dialog", { name: "Delete your account?" });
    const confirm = within(dialog).getByRole("button", { name: "Delete forever" });
    expect(confirm).toBeDisabled();
    await user.type(
      within(dialog).getByLabelText("Type ana@example.com to confirm"),
      "ana@example.com",
    );
    await user.type(within(dialog).getByLabelText("Password", { selector: "input" }), "pw");
    await user.click(confirm);
    expect(actions.deleteAccount).toHaveBeenCalled();
    const sent = actions.deleteAccount.mock.calls[0]?.[1] as FormData;
    expect(sent.get("confirmation")).toBe("ana@example.com");
    expect(
      await within(dialog).findByText("The last super admin cannot be removed or changed."),
    ).toBeInTheDocument();
  });
});
