// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { ResumeButton } from "./subscription-actions";

const mocks = vi.hoisted(() => ({
  resume: vi.fn(),
  toast: vi.fn(),
  router: { refresh: vi.fn(), replace: vi.fn() },
}));
vi.mock("next/navigation", () => ({ useRouter: () => mocks.router }));
vi.mock("../actions/subscription", () => ({ resumeSubscriptionAction: mocks.resume }));
vi.mock("@/components/ui", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  toast: mocks.toast,
}));

const resume = () => {
  renderIntl(<ResumeButton />);
  fireEvent.click(screen.getByRole("button", { name: "Resume subscription" }));
};

beforeEach(() => {
  vi.resetAllMocks();
});

describe("resuming a subscription that was going to end", () => {
  it("says that it renews as usual when somebody charges the next period", async () => {
    mocks.resume.mockResolvedValue({ ok: true, byHand: false });
    resume();
    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith({
        title: "Subscription resumed. It renews as usual.",
        tone: "success",
      });
    });
  });

  it("says that the person pays the next period when nobody charges it any more, and offers it at once", async () => {
    mocks.resume.mockResolvedValue({ ok: true, byHand: true });
    resume();
    await waitFor(() => {
      expect(mocks.toast).toHaveBeenCalledWith({
        title: "Subscription resumed. You pay the next period yourself: we remind you before.",
        tone: "success",
      });
    });
    expect(mocks.router.replace).toHaveBeenCalledWith("/billing?resumed=1");
    expect(mocks.router.refresh).not.toHaveBeenCalled();
  });
});
