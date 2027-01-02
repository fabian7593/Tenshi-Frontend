// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import en from "../messages/en.json";
import { EmailChangeForm } from "./email-change-form";
import { NewsQuestion } from "./news-question";
import { NewsSwitch } from "./news-switch";
import { SessionsList } from "./sessions-list";

const actions = vi.hoisted(() => ({ email: vi.fn(), news: vi.fn() }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn() }),
  usePathname: () => "/account",
}));
vi.mock("../actions/profile", () => ({
  changeEmailAction: actions.email,
  cancelEmailChangeAction: vi.fn(),
  setNewsEmailsAction: actions.news,
}));
vi.mock("../actions/sessions", () => ({
  closeSessionAction: vi.fn(),
  closeOtherSessionsAction: vi.fn(),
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

/** A project says the news in its own way. */
const { news } = en.account;

describe("EmailChangeForm", () => {
  it("asks for the new email and the current password and says a link was sent", async () => {
    actions.email.mockResolvedValue({ ok: true });
    const { user, rerender } = renderIntl(<EmailChangeForm profile={profile} />);
    await user.click(screen.getByRole("button", { name: "Change the email" }));
    await user.type(screen.getByLabelText("New email"), "new@example.com");
    await user.type(screen.getByLabelText("Current password", { selector: "input" }), "secret");
    await user.click(screen.getByRole("button", { name: "Send the link" }));
    expect(actions.email).toHaveBeenCalled();
    // The page comes back with the change that waits: the form gives its place to what to do now
    rerender(<EmailChangeForm profile={{ ...profile, pendingEmail: "new@example.com" }} />);
    expect(screen.getByTestId("pending-email")).toHaveTextContent(
      "We sent a link to new@example.com",
    );
    expect(screen.queryByLabelText("New email")).not.toBeInTheDocument();
  });

  it("shows the pending email", () => {
    renderIntl(<EmailChangeForm profile={{ ...profile, pendingEmail: "new@example.com" }} />);
    expect(screen.getByTestId("pending-email")).toHaveTextContent("new@example.com");
  });

  it("puts a refusal beside its field", async () => {
    actions.email.mockResolvedValue({ fields: { newEmail: "emailInUse" } });
    const { user } = renderIntl(<EmailChangeForm profile={profile} />);
    await user.click(screen.getByRole("button", { name: "Change the email" }));
    await user.type(screen.getByLabelText("New email"), "taken@example.com");
    await user.type(screen.getByLabelText("Current password", { selector: "input" }), "secret");
    await user.click(screen.getByRole("button", { name: "Send the link" }));
    expect(await screen.findByText("That email is already in use.")).toBeVisible();
  });
});

describe("NewsSwitch", () => {
  it("is on for a deliverable email and saves when flipped", async () => {
    actions.news.mockResolvedValue({ ok: true });
    const { user } = renderIntl(<NewsSwitch status="ok" enabled />);
    const toggle = screen.getByRole("switch", { name: news.label });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    await user.click(toggle);
    expect(actions.news).toHaveBeenCalledWith(false);
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("cannot be switched on when the address bounced", () => {
    renderIntl(<NewsSwitch status="bounced" enabled={false} />);
    expect(screen.getByRole("switch", { name: news.label })).toBeDisabled();
  });
});

describe("NewsQuestion", () => {
  it.each([
    [news.question.yes, true],
    [news.question.no, false],
  ])("«%s» is an answer and is saved", async (name, wanted) => {
    actions.news.mockReset();
    actions.news.mockResolvedValue({ ok: true });
    const { user } = renderIntl(<NewsQuestion />);
    await user.click(screen.getByRole("button", { name }));
    expect(actions.news).toHaveBeenCalledWith(wanted);
  });
});

describe("SessionsList limit", () => {
  it("explains a single-session platform and a limit of N, and says nothing without a limit", () => {
    const first = renderIntl(<SessionsList rows={[]} maxPerUser={1} />);
    expect(screen.getByTestId("session-limit")).toHaveTextContent(
      "This platform allows only one session",
    );
    first.unmount();
    const second = renderIntl(<SessionsList rows={[]} maxPerUser={3} />);
    expect(screen.getByTestId("session-limit")).toHaveTextContent("up to 3 sessions");
    second.unmount();
    renderIntl(<SessionsList rows={[]} />);
    expect(screen.queryByTestId("session-limit")).toBeNull();
  });
});
