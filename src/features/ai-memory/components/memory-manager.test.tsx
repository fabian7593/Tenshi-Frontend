// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { MemoryItem, MemoryView } from "../memory-rules";

const actions = vi.hoisted(() => ({
  addMemoryAction: vi.fn(),
  editMemoryAction: vi.fn(),
  deleteMemoryAction: vi.fn(),
  deleteAllMemoryAction: vi.fn(),
  setMyMemoryAction: vi.fn(),
  setChatPrivateAction: vi.fn(),
  answerMemoryAction: vi.fn(),
  setCompanyMemoryAction: vi.fn(),
}));
vi.mock("../actions", () => actions);

import { MemoryManager } from "./memory-manager";

const item = (id: number, text: string): MemoryItem => ({
  id,
  text,
  source: "asked",
  createdAt: "2026-12-01T10:00:00.000Z",
  updatedAt: "2026-12-01T10:00:00.000Z",
});

const view = (over: Partial<MemoryView> = {}): MemoryView => ({
  mode: "explicit",
  active: true,
  person: true,
  company: { enabled: true, canEdit: false },
  chatPrivate: null,
  limits: { maxItems: 50, maxChars: 300 },
  items: [],
  ...over,
});

describe("what the AI remembers (the tab of the account)", () => {
  beforeEach(() => {
    Object.values(actions).forEach((action) => action.mockReset());
  });

  it("is empty with an example, and says it is never shared", () => {
    renderIntl(<MemoryManager initial={view()} companyName="Acme" />);
    expect(screen.getByText("The AI does not remember anything about you yet")).toBeVisible();
    expect(screen.getByText(/it is never shared with other people or companies/)).toBeVisible();
    expect(screen.getByText(/they stay in Acme\./)).toBeVisible();
    expect(screen.getByText(/It keeps only what you ask/)).toBeVisible();
  });

  it("adds what the person writes, and says why private data is refused", async () => {
    actions.addMemoryAction
      .mockResolvedValueOnce({ view: { kind: "refused", reason: "sensitive" } })
      .mockResolvedValueOnce({ ok: true, value: item(7, "I prefer short answers") });
    renderIntl(<MemoryManager initial={view()} companyName={null} />);
    fireEvent.click(screen.getByTestId("memory-add"));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByTestId("memory-text"), {
      target: { value: "My password is 1234" },
    });
    fireEvent.click(within(dialog).getByTestId("memory-save"));
    expect(await within(dialog).findByText(/the AI never keeps that/)).toBeVisible();
    fireEvent.change(within(dialog).getByTestId("memory-text"), {
      target: { value: "  I prefer short answers " },
    });
    fireEvent.click(within(dialog).getByTestId("memory-save"));
    await waitFor(() => {
      expect(screen.getByTestId("memory-item")).toHaveTextContent("I prefer short answers");
    });
    expect(actions.addMemoryAction).toHaveBeenLastCalledWith({
      text: "I prefer short answers",
      conversationId: null,
      messageId: null,
    });
    expect(screen.getByTestId("memory-count")).toHaveTextContent("1 of 50");
  });

  it("refuses a text over the limit before sending it", async () => {
    renderIntl(
      <MemoryManager
        initial={view({ limits: { maxItems: 50, maxChars: 10 } })}
        companyName={null}
      />,
    );
    fireEvent.click(screen.getByTestId("memory-add"));
    const dialog = await screen.findByRole("dialog");
    fireEvent.change(within(dialog).getByTestId("memory-text"), {
      target: { value: "far too long a text" },
    });
    fireEvent.click(within(dialog).getByTestId("memory-save"));
    expect(
      await within(dialog).findByText("It is too long: keep it to 10 characters."),
    ).toBeVisible();
    expect(actions.addMemoryAction).not.toHaveBeenCalled();
  });

  it("deletes one and everything only after asking", async () => {
    actions.deleteMemoryAction.mockResolvedValue({ ok: true, value: null });
    actions.deleteAllMemoryAction.mockResolvedValue({ ok: true, value: 1 });
    renderIntl(
      <MemoryManager
        initial={view({ items: [item(1, "Works in sales"), item(2, "Likes tables")] })}
        companyName={null}
      />,
    );
    fireEvent.click(screen.getAllByTestId("memory-delete")[0]!);
    const one = await screen.findByRole("dialog", { name: "Delete this memory?" });
    fireEvent.click(within(one).getByRole("button", { name: "Delete" }));
    await waitFor(() => {
      expect(screen.getAllByTestId("memory-item")).toHaveLength(1);
    });
    expect(actions.deleteMemoryAction).toHaveBeenCalledWith(1);

    await waitFor(() => {
      expect(screen.getByTestId("memory-delete-all")).toBeEnabled();
    });
    fireEvent.click(screen.getByTestId("memory-delete-all"));
    const all = await screen.findByRole("dialog", {
      name: "Delete everything the AI remembers?",
    });
    expect(all).toHaveTextContent("The AI forgets the 1 thing it remembers about you here.");
    fireEvent.click(within(all).getByRole("button", { name: "Delete everything" }));
    expect(
      await screen.findByText("The AI does not remember anything about you yet"),
    ).toBeVisible();
  });

  it("turns the memory on, and cannot add while it is off or the company turned it off", async () => {
    actions.setMyMemoryAction.mockResolvedValue({ ok: true, value: true });
    renderIntl(
      <MemoryManager initial={view({ person: false, active: false })} companyName={null} />,
    );
    expect(screen.queryByTestId("memory-add")).toBeNull();
    const memorySwitch = screen.getByRole("switch", {
      name: "Let the AI remember things about me",
    });
    fireEvent.click(memorySwitch);
    await waitFor(() => {
      expect(memorySwitch).toHaveAttribute("aria-checked", "true");
    });
    await waitFor(() => {
      expect(screen.getByTestId("memory-add")).toBeEnabled();
    });
  });

  it("says when the company turned it off and keeps the list", () => {
    renderIntl(
      <MemoryManager
        initial={view({
          active: false,
          company: { enabled: false, canEdit: false },
          items: [item(1, "Works in sales")],
        })}
        companyName="Acme"
      />,
    );
    expect(screen.getByTestId("memory-company-off")).toBeVisible();
    expect(screen.getByTestId("memory-item")).toHaveTextContent("Works in sales");
    expect(screen.getByTestId("memory-add")).toBeDisabled();
  });
});
