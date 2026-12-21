// @vitest-environment jsdom
import { act, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { NoticeTopic } from "../schemas";
import { NoticeChoices } from "./notice-choices";

const save = vi.fn();
vi.mock("../actions/notices", () => ({
  setNoticeChoiceAction: (choice: unknown) => save(choice) as Promise<unknown>,
}));

const topics: NoticeTopic[] = [
  {
    key: "security",
    name: "Security",
    description: "Password",
    email: { on: true, fixed: true },
    inApp: null,
  },
  {
    key: "payments",
    name: "Payments",
    description: "Charges",
    email: { on: true, fixed: false },
    inApp: { on: true, fixed: true },
  },
];

describe("choosing which notices to receive", () => {
  beforeEach(() => save.mockReset());

  it("shows a switch for what can be chosen and a lock for what always arrives", () => {
    renderIntl(<NoticeChoices topics={topics} />);
    expect(screen.getAllByRole("switch")).toHaveLength(1);
    const [security, payments] = screen.getAllByRole("listitem");
    expect(within(security as HTMLElement).queryByRole("switch")).toBeNull();
    expect(within(security as HTMLElement).getByText("Always")).toBeInTheDocument();
    expect(within(payments as HTMLElement).getByText("Payments, In the app:")).toBeInTheDocument();
  });

  it("says why a locked channel always arrives", () => {
    renderIntl(<NoticeChoices topics={topics} />);
    expect(
      screen.getByRole("button", { name: "Why Security always arrives by Email" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Why Payments always arrives by In the app" }),
    ).toBeInTheDocument();
  });

  it("saves one channel of one topic at a time", async () => {
    save.mockResolvedValue({ ok: true });
    renderIntl(<NoticeChoices topics={topics} />);
    const email = screen.getByRole("switch", { name: "Payments: Email" });
    await userEvent.click(email);
    expect(save).toHaveBeenCalledWith({ topic: "payments", channel: "email", on: false });
    expect(email).toHaveAttribute("aria-checked", "false");
  });

  it("goes back to what it was when it could not be saved", async () => {
    save.mockResolvedValue({ error: "unavailable" });
    renderIntl(<NoticeChoices topics={topics} />);
    const email = screen.getByRole("switch", { name: "Payments: Email" });
    await userEvent.click(email);
    await act(async () => Promise.resolve());
    expect(email).toHaveAttribute("aria-checked", "true");
  });
});
