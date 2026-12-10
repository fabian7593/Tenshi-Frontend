// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PlanOver } from "../plan-fit-rules";
import { BackToDefaultDialog } from "./back-to-default";
import { OverNotice } from "./over-notice";
import { PausePreviewNote } from "./pause-preview";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
const cancel = vi.fn<
  (
    reason: string,
    comment: string,
  ) => Promise<{ ok?: true; view?: { kind: string; reason?: string } }>
>(() => Promise.resolve({ ok: true }));
vi.mock("../actions/subscription", () => ({
  cancelSubscriptionAction: (reason: string, comment: string) => cancel(reason, comment),
}));

const people: PlanOver = { metric: "members", limit: 2, used: 4, members: 4, invitations: 0 };
const invited: PlanOver = { metric: "members", limit: 8, used: 9, members: 7, invitations: 2 };
const clients: PlanOver = {
  metric: "client_workspaces",
  limit: 0,
  used: 1,
  members: null,
  invitations: null,
};

beforeEach(() => {
  cancel.mockClear();
  refresh.mockClear();
});

describe("OverNotice", () => {
  it("says one sentence per limit, with a link to the page that fixes it", () => {
    renderIntl(<OverNotice planName="Pro" over={[people, clients]} />);
    const notice = screen.getByTestId("plan-over");
    expect(notice).toHaveTextContent("Pro does not fit what you have now");
    expect(notice).toHaveTextContent(
      "You have 4 people and Pro allows 2. Remove 2 or choose another plan.",
    );
    expect(notice).toHaveTextContent(
      "You have 1 active client workspace and Pro allows 0. Pause or hand over 1 or choose another plan.",
    );
    expect(screen.getByRole("link", { name: "Go to Members" })).toHaveAttribute(
      "href",
      "/org/members",
    );
    expect(screen.getByRole("link", { name: "Go to Clients" })).toHaveAttribute(
      "href",
      "/org/clients",
    );
    expect(screen.queryByRole("link", { name: "Go to Invitations" })).toBeNull();
    // Shown with the card, it is not an alert; after a refusal it is
    expect(notice).not.toHaveAttribute("role");
  });

  it("counts the pending invitations and links to them; a refusal is read at once", () => {
    renderIntl(<OverNotice planName="Pro" over={[invited]} live />);
    const notice = screen.getByRole("alert");
    expect(notice).toHaveTextContent(
      "You have 9 people (counting 2 pending invitations) and Pro allows 8. Remove 1 or choose another plan.",
    );
    expect(screen.getByRole("link", { name: "Go to Invitations" })).toHaveAttribute(
      "href",
      "/org/invitations",
    );
  });

  it("names a limit it does not know with the name of its metric", () => {
    renderIntl(
      <OverNotice
        planName="Pro"
        over={[{ metric: "projects", limit: 3, used: 5, members: null, invitations: null }]}
      />,
    );
    expect(screen.getByTestId("plan-over")).toHaveTextContent("Lower it by 2");
    expect(screen.queryByRole("link")).toBeNull();
  });

  it("speaks Spanish, as the brief writes it", () => {
    renderIntl(<OverNotice planName="Pro" over={[people]} />, { locale: "es" });
    expect(screen.getByTestId("plan-over")).toHaveTextContent(
      "Tienes 4 personas y Pro permite 2. Quita 2 o elige otro plan.",
    );
  });
});

describe("PausePreviewNote", () => {
  it("says what will be paused, that nothing is deleted, and where to choose first", () => {
    renderIntl(<PausePreviewNote planName="Free" over={[invited, { ...clients, used: 2 }]} />);
    const note = screen.getByTestId("pause-preview");
    expect(note).toHaveAttribute("data-pauses", "some");
    // 1 too many: the newest invitation is canceled and nobody is paused; 2 client spaces are
    expect(note).toHaveTextContent("2 client workspaces will be paused.");
    expect(note).toHaveTextContent("1 pending invitation is canceled.");
    expect(note).toHaveTextContent("Nothing is deleted");
    expect(screen.getByRole("link", { name: "Choose who stays active" })).toHaveAttribute(
      "href",
      "/org/members",
    );
    expect(screen.getByRole("link", { name: "Choose which clients stay active" })).toHaveAttribute(
      "href",
      "/org/clients",
    );
  });

  it("joins people and client spaces in one sentence, in Spanish too", () => {
    renderIntl(<PausePreviewNote planName="Free" over={[people, clients]} />, { locale: "es" });
    expect(screen.getByTestId("pause-preview")).toHaveTextContent(
      "Se pausarán 2 personas y 1 espacio de cliente.",
    );
  });

  it("says when everything fits", () => {
    renderIntl(<PausePreviewNote planName="Free" over={[]} />);
    const note = screen.getByTestId("pause-preview");
    expect(note).toHaveAttribute("data-pauses", "none");
    expect(note).toHaveTextContent("Everything you have fits in Free: nothing will be paused.");
  });
});

describe("BackToDefaultDialog", () => {
  const show = (onClose = vi.fn()) =>
    renderIntl(
      <BackToDefaultDialog
        defaultName="Free"
        currentName="Pro"
        on="2026-12-27T12:00:00Z"
        over={[people]}
        onClose={onClose}
      />,
    );

  it("says when it happens and what will be paused, and goes back with a cancel", async () => {
    const onClose = vi.fn();
    const { user } = show(onClose);
    const dialog = screen.getByRole("dialog", { name: "Back to Free?" });
    expect(dialog).toHaveTextContent("You keep Pro until December 27, 2026");
    expect(within(dialog).getByTestId("pause-preview")).toHaveTextContent(
      "2 people will be paused.",
    );
    await user.click(within(dialog).getByRole("button", { name: "Back to Free" }));
    expect(cancel).toHaveBeenCalledWith("", "");
    expect(onClose).toHaveBeenCalled();
    expect(refresh).toHaveBeenCalled();
  });

  it("keeps the dialog open with the reason when the backend refuses", async () => {
    cancel.mockResolvedValueOnce({ view: { kind: "refused", reason: "already_canceled" } });
    const onClose = vi.fn();
    const { user } = show(onClose);
    await user.click(screen.getByRole("button", { name: "Back to Free" }));
    expect(onClose).not.toHaveBeenCalled();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("keeps the plan with the other button", async () => {
    const onClose = vi.fn();
    const { user } = show(onClose);
    await user.click(screen.getByRole("button", { name: "Keep Pro" }));
    expect(onClose).toHaveBeenCalled();
    expect(cancel).not.toHaveBeenCalled();
  });
});
