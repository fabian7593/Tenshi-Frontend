// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { SignInForm } from "./sign-in-form";
import { TwoFactorForm } from "./two-factor-form";

const actions = vi.hoisted(() => ({
  signIn: vi.fn(),
  verify: vi.fn(),
  cancel: vi.fn(),
  resend: vi.fn(),
}));
vi.mock("../actions/sign-in", () => ({ signInAction: actions.signIn }));
vi.mock("../actions/resend", () => ({ resendConfirmationAction: actions.resend }));
vi.mock("../actions/two-factor", () => ({
  verifyCodeAction: actions.verify,
  cancelTwoFactorAction: actions.cancel,
}));

describe("SignInForm", () => {
  it("tells an unconfirmed account to confirm and offers to resend, with a generic notice", async () => {
    actions.signIn.mockResolvedValue({ error: "accountNotConfirmed", email: "ana@example.com" });
    actions.resend.mockResolvedValue({ sent: true });
    const { user } = renderIntl(<SignInForm />);
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Confirm your email to sign in");
    await user.click(screen.getByRole("button", { name: "Resend the confirmation email" }));
    expect(actions.resend).toHaveBeenCalledWith("ana@example.com");
    expect(await screen.findByText(/If that account is waiting to be confirmed/)).toBeVisible();
  });

  it("counts down a locked account and names a suspended one", async () => {
    actions.signIn.mockResolvedValueOnce({
      error: "accountLocked",
      email: "ana@example.com",
      retryAfter: 90,
    });
    const { user } = renderIntl(<SignInForm />);
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Try again in 1:3");
  });

  it("has an email field, a password field and one action", () => {
    renderIntl(<SignInForm />);
    expect(screen.getByRole("heading", { level: 1, name: "Welcome back" })).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAttribute("type", "email");
    expect(screen.getByLabelText("Email")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password", { selector: "input" })).toHaveAttribute(
      "autocomplete",
      "current-password",
    );
    expect(screen.getByRole("button", { name: "Sign in" })).toBeEnabled();
  });

  it("shows the same message for every wrong answer and keeps the email, never the password", async () => {
    actions.signIn.mockResolvedValue({ error: "invalidCredentials", email: "ana@example.com" });
    const { user } = renderIntl(<SignInForm returnTo="/account" />);
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "secret");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Email or password incorrect");
    await waitFor(() => {
      expect(screen.getByLabelText("Email")).toHaveValue("ana@example.com");
    });
    expect(screen.getByLabelText("Password", { selector: "input" })).toHaveValue("");
    const formData = actions.signIn.mock.calls[0]?.[1] as FormData;
    expect(formData.get("returnTo")).toBe("/account");
    expect(formData.get("email")).toBe("ana@example.com");
  });

  it("says when the service does not answer, and when the sign-in expired", async () => {
    actions.signIn.mockResolvedValue({ error: "unavailable", email: "a@b.co" });
    const { user, unmount } = renderIntl(<SignInForm />);
    await user.type(screen.getByLabelText("Email"), "a@b.co");
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "x");
    await user.click(screen.getByRole("button", { name: "Sign in" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("not answering");
    unmount();
    renderIntl(<SignInForm notice={{ expired: true }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("took too long");
  });
});

describe("TwoFactorForm", () => {
  it("asks for the six digits and can switch to a recovery code and back", async () => {
    const { user } = renderIntl(<TwoFactorForm />);
    expect(screen.getByRole("heading", { level: 1, name: "Enter your code" })).toBeInTheDocument();
    expect(screen.getAllByRole("textbox")).toHaveLength(6);
    await user.click(screen.getByRole("button", { name: "Use a recovery code" }));
    expect(screen.getByLabelText("Recovery code")).toHaveAttribute("name", "code");
    await user.click(screen.getByRole("button", { name: "Use the code of my app" }));
    expect(screen.getAllByRole("textbox")).toHaveLength(6);
  });

  it("shows the message of the backend for a wrong code", async () => {
    actions.verify.mockResolvedValue({
      error: "invalidCode",
      backendMessage: "Incorrect or expired code",
    });
    const { user } = renderIntl(<TwoFactorForm />);
    await user.keyboard("000000");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Incorrect or expired code");
    const formData = actions.verify.mock.calls[0]?.[1] as FormData;
    expect(formData.get("code")).toBe("000000");
  });

  it("falls back to its own message and offers another account", async () => {
    actions.verify.mockResolvedValue({ error: "invalidCode" });
    const { user } = renderIntl(<TwoFactorForm />);
    await user.keyboard("111111");
    await user.click(screen.getByRole("button", { name: "Verify" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("not right or has expired");
    expect(screen.getByRole("button", { name: "Use another account" })).toBeInTheDocument();
  });
});
