// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { Toaster } from "@/components/ui";
import { PauseButton, PausedBadge } from "./pause-client";
import { TransferCard } from "./transfer-card";

const pause = vi.hoisted(() => vi.fn());
vi.mock("../actions/clients", () => ({ pauseClientAction: pause, transferClientAction: vi.fn() }));

describe("pausing a client space", () => {
  it("asks first, then pauses", async () => {
    pause.mockResolvedValueOnce({ ok: true });
    const { user } = renderIntl(<PauseButton id="ws-1" name="Bella Bakery" paused={false} />);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    const dialog = screen.getByRole("dialog", { name: "Pause Bella Bakery?" });
    expect(dialog).toHaveTextContent("Nobody will be able to enter until you resume it.");
    await user.click(within(dialog).getByRole("button", { name: "Pause" }));
    expect(pause).toHaveBeenCalledWith("ws-1", true);
    await vi.waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });

  it("keeps the question open with the reason when the pause is refused", async () => {
    pause.mockResolvedValueOnce({
      ok: false,
      view: { kind: "refused", reason: "workspace_paused" },
    });
    const { user } = renderIntl(<PauseButton id="ws-1" name="Bella Bakery" paused={false} />);
    await user.click(screen.getByRole("button", { name: "Pause" }));
    await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Pause" }));
    expect(await within(screen.getByRole("dialog")).findByRole("alert")).toBeInTheDocument();
  });

  it("resumes at once, and without room leaves the plan sheet alone to speak", async () => {
    pause.mockResolvedValueOnce({
      ok: false,
      view: { kind: "refused", reason: "client_workspaces_limit", facts: { limit: 2, used: 2 } },
    });
    const { user } = renderIntl(
      <>
        <PauseButton id="ws-1" name="Bella Bakery" paused />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Resume" }));
    expect(pause).toHaveBeenCalledWith("ws-1", false);
    // The plan sheet of the app offers "Change plan" (it reads the 402 itself): no second window and no second note
    await vi.waitFor(() => {
      expect(screen.getByRole("button", { name: "Resume" })).toBeEnabled();
    });
    expect(screen.queryByText(/client spaces/)).toBeNull();
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("says why when resuming fails for another reason", async () => {
    pause.mockResolvedValueOnce({ ok: false, view: { kind: "forbidden" } });
    const { user } = renderIntl(
      <>
        <PauseButton id="ws-1" name="Bella Bakery" paused />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Resume" }));
    expect(await screen.findByText("You don't have permission to do this.")).toBeInTheDocument();
  });
});

describe("handing a space over", () => {
  const people = [
    { userId: "u-1", name: "Berta Baker", email: "berta@example.com" },
    { userId: "u-2", name: "", email: "noname@example.com" },
  ];

  it("with nobody of the client inside, says what is missing and opens its invitations", () => {
    renderIntl(<TransferCard clientId="ws-1" clientName="Bella Bakery" people={[]} savedCards />);
    expect(screen.getByTestId("transfer-card")).toHaveTextContent(
      "Nobody of Bella Bakery has joined this space yet",
    );
    expect(
      screen.getByRole("button", { name: "Invite someone of Bella Bakery" }),
    ).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Hand over…" })).toBeNull();
  });

  it("in a paused space it says to resume it first (nobody enters it to invite)", () => {
    renderIntl(
      <TransferCard clientId="ws-1" clientName="Bella Bakery" people={[]} savedCards paused />,
    );
    expect(screen.getByTestId("transfer-card")).toHaveTextContent("Resume it first");
    expect(screen.queryByRole("button", { name: /Invite someone/ })).toBeNull();
  });

  it("the new owner is chosen by name, and the confirmation says who and which space", async () => {
    const { user } = renderIntl(
      <TransferCard clientId="ws-1" clientName="Bella Bakery" people={people} savedCards />,
    );
    expect(screen.getByRole("button", { name: "Hand over…" })).toBeDisabled();
    await user.click(screen.getByRole("combobox", { name: "New owner" }));
    expect(screen.getByRole("option", { name: "noname@example.com" })).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Berta Baker (berta@example.com)" }));
    await user.click(screen.getByRole("button", { name: "Hand over…" }));
    expect(screen.getByRole("dialog")).toHaveTextContent("Hand Bella Bakery over to Berta Baker?");
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Any card your agency saved in Bella Bakery is taken out and never charged again.",
    );
    expect(screen.getByRole("dialog")).toHaveTextContent("from then on Berta Baker pays it.");
  });
});

describe("PausedBadge", () => {
  it("says why a space is paused: the plan or a person of the agency", async () => {
    const { user, unmount } = renderIntl(<PausedBadge reason="plan_limit" />);
    expect(screen.getByTestId("client-paused")).toHaveTextContent("Paused");
    await user.click(screen.getByRole("button", { name: "About paused spaces" }));
    expect(screen.getByRole("note")).toHaveTextContent("The plan of your agency got smaller");
    unmount();
    const manual = renderIntl(<PausedBadge reason="manual" />);
    await manual.user.click(screen.getByRole("button", { name: "About paused spaces" }));
    expect(screen.getByRole("note")).toHaveTextContent("Someone of your agency paused this space.");
  });
});
