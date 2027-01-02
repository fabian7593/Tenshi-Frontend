// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import en from "../messages/en.json";
import { EmailChangeForm } from "./email-change-form";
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
  cancelEmail: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/account",
}));
vi.mock("../actions/profile", () => ({
  saveProfileAction: actions.profile,
  changePasswordAction: actions.password,
  changeEmailAction: vi.fn(),
  cancelEmailChangeAction: actions.cancelEmail,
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

/** A project says the news in its own way. */
const marketing = en.account.privacy.consents.marketing.title;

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
  it("edits the profile for any role; the user name is shown but not editable, and the email has its own card", () => {
    renderIntl(<ProfileForm profile={profile} />);
    expect(screen.getByLabelText("First name")).toHaveValue("Ana");
    expect(screen.getByLabelText("First name")).not.toHaveAttribute("readonly");
    expect(screen.queryByLabelText("Email")).not.toBeInTheDocument();
    expect(screen.getByLabelText("User name")).toHaveAttribute("readonly");
    expect(screen.getByRole("button", { name: "Save changes" })).toBeInTheDocument();
    expect(screen.queryByText(/cannot edit the profile/)).not.toBeInTheDocument();
  });

  it("hides the user name when the account has none", () => {
    renderIntl(<ProfileForm profile={{ ...profile, userName: "" }} />);
    expect(screen.queryByLabelText("User name")).not.toBeInTheDocument();
  });

  it("changes the email behind a button, and takes back a change that waits for its link", async () => {
    const { user, rerender } = renderIntl(<EmailChangeForm profile={profile} />);
    expect(screen.getByText(/You sign in with ana@example.com/)).toBeInTheDocument();
    expect(screen.queryByLabelText("New email")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Change the email" }));
    expect(screen.getByLabelText("New email")).toBeInTheDocument();
    rerender(<EmailChangeForm profile={{ ...profile, pendingEmail: "new@example.com" }} />);
    expect(screen.getByText(/We sent a link to new@example.com/)).toBeInTheDocument();
    expect(screen.queryByLabelText("New email")).not.toBeInTheDocument();
    actions.cancelEmail.mockResolvedValueOnce({ ok: true });
    await user.click(screen.getByRole("button", { name: "Cancel the change" }));
    expect(actions.cancelEmail).toHaveBeenCalledTimes(1);
  });

  it("saves the profile and shows the refusal of the backend", async () => {
    actions.profile.mockResolvedValue({ fields: { avatarUrl: "invalidUrl" } });
    const { user } = renderIntl(<ProfileForm profile={profile} />);
    await user.type(screen.getByLabelText("Phone"), "88887777");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    const data = actions.profile.mock.calls[0]?.[1] as FormData;
    expect(data.get("phone")).toBe("+50688887777");
    expect(data.has("language")).toBe(false);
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
      within(screen.getByRole("dialog")).getByRole("button", { name: "Close them all" }),
    );
    expect(actions.closeOthers).toHaveBeenCalled();
  });
});

describe("PrivacyPanel", () => {
  const links = {
    terms: { href: "/terms", external: false },
    privacy: { href: "/privacy", external: false },
  };

  it("sends to Preferences for the news when their switch is there: one place for the same choice", () => {
    renderIntl(
      <PrivacyPanel consents={[]} links={links} news email="ana@example.com" twoFactor={false} />,
    );
    expect(screen.queryByRole("switch")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Go to Preferences" })).toHaveAttribute(
      "href",
      "/account/preferences",
    );
  });

  it("the link to read an accepted text is big enough for a finger on a phone", () => {
    renderIntl(
      <PrivacyPanel
        consents={[{ type: "privacy", active: true, grantedAt: null }]}
        links={links}
        email="ana@example.com"
        twoFactor={false}
      />,
    );
    // 44 px high (min-h-11): a word alone is 20 px, too small to touch
    expect(screen.getByRole("link", { name: "Read: Privacy policy" })).toHaveClass(
      "inline-flex",
      "min-h-11",
    );
  });

  it("exports with a link, says what was accepted and when, and asks for the typed email before deleting", async () => {
    actions.consent.mockResolvedValue({ ok: true });
    actions.deleteAccount.mockResolvedValue({
      error: "backend",
      backend: { kind: "refused", reason: "last_super_admin" },
    });
    const { user } = renderIntl(
      <PrivacyPanel
        consents={[
          { type: "marketing", active: true, grantedAt: null },
          { type: "terms", active: true, grantedAt: "2026-03-04T10:00:00.000Z" },
        ]}
        links={links}
        email="ana@example.com"
        twoFactor
      />,
    );
    expect(screen.getByRole("link", { name: "Download the file" })).toHaveAttribute(
      "href",
      // It says who the page was drawn for: another person in another tab does not get this file
      expect.stringMatching(/^\/account\/privacy\/export\?drawn_for=/),
    );
    expect(screen.getByRole("switch", { name: marketing })).toHaveAttribute("aria-checked", "true");
    // A text that was accepted is not a switch: taking it back would only close the app
    expect(screen.queryByRole("switch", { name: "Terms of use" })).not.toBeInTheDocument();
    expect(screen.getByText("You accepted it on March 4, 2026")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Read: Terms of use" })).toHaveAttribute(
      "href",
      "/terms",
    );
    // The policy was never accepted here: nothing says it was
    expect(screen.queryByText("Privacy policy")).not.toBeInTheDocument();
    await user.click(screen.getByRole("switch", { name: marketing }));
    expect(actions.consent).toHaveBeenCalledWith({ type: "marketing", granted: false });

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
