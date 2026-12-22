// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { ConfirmAgain } from "./confirm-again";

const resend = vi.hoisted(() => vi.fn());
vi.mock("../actions/resend", () => ({ resendConfirmationAction: resend }));

describe("another confirmation link", () => {
  beforeEach(() => {
    resend.mockReset();
  });

  it("asks only for the email, and says the same for every address", async () => {
    resend.mockResolvedValue({ sent: true });
    const { user } = renderIntl(<ConfirmAgain />);
    await user.type(screen.getByRole("textbox", { name: "Email" }), " ana@example.com ");
    await user.click(screen.getByRole("button", { name: "Send me another link" }));
    expect(resend).toHaveBeenCalledWith("ana@example.com");
    expect(await screen.findByText(/If that account is waiting/)).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
  });

  it("says in the field what is wrong, and lets it be tried again after too many times", async () => {
    resend.mockResolvedValue({ error: "tooManyRequests" });
    const { user } = renderIntl(<ConfirmAgain />);
    await user.type(screen.getByRole("textbox", { name: "Email" }), "nope");
    await user.click(screen.getByRole("button", { name: "Send me another link" }));
    expect(screen.getByText(/Enter a valid email/)).toBeInTheDocument();
    expect(resend).not.toHaveBeenCalled();
    await user.type(screen.getByRole("textbox", { name: "Email" }), "@example.com");
    await user.click(screen.getByRole("button", { name: "Send me another link" }));
    expect(await screen.findByText(/Too many attempts/)).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Email" })).toBeInTheDocument();
  });
});
