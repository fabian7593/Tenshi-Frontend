// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import legal from "../../legal/messages/en.json";
import { ForgotPasswordForm } from "./forgot-form";
import { RegisterForm } from "./register-form";
import { ResetPasswordForm } from "./reset-form";
import { SignInForm } from "./sign-in-form";

const actions = vi.hoisted(() => ({
  register: vi.fn(),
  forgot: vi.fn(),
  reset: vi.fn(),
  signIn: vi.fn(),
}));
vi.mock("../actions/register", () => ({ registerAction: actions.register }));
vi.mock("../actions/recover", () => ({
  forgotPasswordAction: actions.forgot,
  resetPasswordAction: actions.reset,
}));
vi.mock("../actions/sign-in", () => ({ signInAction: actions.signIn }));

describe("RegisterForm", () => {
  it("has the box of the news only when the application asks for them, never ticked", () => {
    const plain = renderIntl(<RegisterForm />);
    expect(screen.queryByTestId("news-box")).toBeNull();
    plain.unmount();
    renderIntl(<RegisterForm askNews />);
    expect(screen.getByRole("checkbox", { name: legal.legal.news.label })).not.toBeChecked();
  });

  it("validates in the browser with the same schema, per field, and does not call the server", async () => {
    const { user } = renderIntl(<RegisterForm />);
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findAllByText("This field is required.")).toHaveLength(4);
    expect(screen.getByLabelText("Email")).toHaveAttribute("aria-invalid", "true");
    await user.type(screen.getByLabelText("First name"), "Ana");
    await user.type(screen.getByLabelText("Last name"), "Rojas");
    await user.type(screen.getByLabelText("Email"), "ana@example");
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "abc");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText(/Enter a valid email/)).toBeInTheDocument();
    expect(screen.getByText(/does not meet every rule/)).toBeInTheDocument();
    expect(actions.register).not.toHaveBeenCalled();
  });

  it("ticks the checklist while the password is typed", async () => {
    const { user } = renderIntl(<RegisterForm />);
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "Abcdef1!");
    expect(screen.getByText("A symbol, such as ! # $ ? or -").closest("li")).toHaveAttribute(
      "data-met",
      "true",
    );
  });

  it("sends a valid form and ends with 'check your email'; the server's answer per field is shown", async () => {
    actions.register.mockResolvedValueOnce({
      fields: { email: "invalidEmail" },
      values: { firstName: "Ana", lastName: "Rojas", email: "ana@example.com" },
    });
    const { user } = renderIntl(<RegisterForm />);
    await user.type(screen.getByLabelText("First name"), "Ana");
    await user.type(screen.getByLabelText("Last name"), "Rojas");
    await user.type(screen.getByLabelText("Email"), "ana@example.com");
    await user.type(screen.getByLabelText("Password", { selector: "input" }), "Abcdef1!");
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByText(/Enter a valid email/)).toBeInTheDocument();
    const data = actions.register.mock.calls[0]?.[1] as FormData;
    expect(data.get("email")).toBe("ana@example.com");
    actions.register.mockResolvedValueOnce({ done: true, values: { email: "ana@example.com" } });
    await user.click(screen.getByRole("button", { name: "Create account" }));
    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByText(/ana@example.com/)).toBeInTheDocument();
  });
});

describe("ForgotPasswordForm and ResetPasswordForm", () => {
  it("shows the same message after any email", async () => {
    actions.forgot.mockResolvedValue({ done: true, values: { email: "x@example.com" } });
    const { user } = renderIntl(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("Email"), "x@example.com");
    await user.click(screen.getByRole("button", { name: "Send the link" }));
    expect(await screen.findByText(/If an account exists for that email/)).toBeInTheDocument();
  });

  it("refuses a wrong email in the browser", async () => {
    const { user } = renderIntl(<ForgotPasswordForm />);
    await user.type(screen.getByLabelText("Email"), "nope");
    await user.click(screen.getByRole("button", { name: "Send the link" }));
    expect(await screen.findByText(/Enter a valid email/)).toBeInTheDocument();
  });

  it("the reset form carries the token, ticks the rules and shows a refusal", async () => {
    actions.reset.mockResolvedValue({ error: "linkExpired" });
    const { user } = renderIntl(<ResetPasswordForm token="tok-1234567890" />);
    await user.type(screen.getByLabelText("New password", { selector: "input" }), "Abcdef1!");
    await user.click(screen.getByRole("button", { name: "Change the password" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "This link expired or was already used. Ask for a new link",
    );
    expect(screen.getByRole("link", { name: "Ask for a new link" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    const data = actions.reset.mock.calls[0]?.[1] as FormData;
    expect(data.get("token")).toBe("tok-1234567890");
    await waitFor(() => {
      expect(screen.getByText("An uppercase letter").closest("li")).toHaveAttribute(
        "data-met",
        "true",
      );
    });
  });
});

describe("SignInForm extras", () => {
  it("links to recovery and registration, and offers only the providers the operator turned on", () => {
    renderIntl(<SignInForm providers={["google", "github"]} />);
    expect(screen.getByRole("link", { name: "Forgot your password?" })).toHaveAttribute(
      "href",
      "/forgot-password",
    );
    expect(screen.getByRole("link", { name: "Create an account" })).toHaveAttribute(
      "href",
      "/register",
    );
    expect(screen.getByRole("link", { name: "Continue with Google" })).toHaveAttribute(
      "href",
      "/oauth/google/start",
    );
    expect(screen.getByRole("link", { name: "Continue with GitHub" })).toBeInTheDocument();
  });

  it("says why the session was closed, and what to do when it was not the person", () => {
    renderIntl(<SignInForm notice={{ ended: "session_closed" }} />);
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Your session was closed from another of your devices",
    );
  });

  it("shows no social buttons by default and the notices of the page", () => {
    renderIntl(<SignInForm notice={{ reset: true }} />);
    expect(screen.queryByRole("link", { name: /Continue with/ })).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Your password was changed");
  });
});
