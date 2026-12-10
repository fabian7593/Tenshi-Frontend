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

describe("handing over a paused space", () => {
  it("says to resume it first when the person still has to be invited (nobody enters a paused space)", () => {
    const { unmount } = renderIntl(
      <TransferCard clientId="ws-1" clientName="Bella Bakery" paused />,
    );
    expect(screen.getByTestId("transfer-card")).toHaveTextContent("resume the space first");
    expect(screen.getByTestId("transfer-card")).not.toHaveTextContent("First enter this space");
    unmount();
    renderIntl(<TransferCard clientId="ws-1" clientName="Bella Bakery" />);
    expect(screen.getByTestId("transfer-card")).toHaveTextContent("First enter this space");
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
