// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { LeadRow } from "../dal/leads";
import type { LeadFormState } from "../schemas";

const mocks = vi.hoisted(() => ({ send: vi.fn(), change: vi.fn(), remove: vi.fn() }));
vi.mock("../actions/send", () => ({ sendLeadAction: mocks.send }));
vi.mock("../actions/manage", () => ({
  changeLeadAction: mocks.change,
  removeLeadAction: mocks.remove,
}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/platform/leads",
  useSearchParams: () => new URLSearchParams(),
}));
const { LeadForm } = await import("./lead-form");
const { LeadSheet } = await import("./lead-sheet");

const privacy = { href: "/privacy", external: false };
const lead: LeadRow = {
  id: "1",
  kind: "demo",
  email: "maria@bakery.example",
  name: "Maria Rojas",
  company: "Corner Bakery",
  message: "Can we see the calendar?",
  language: "es",
  status: "new",
  notes: "",
  at: "2026-12-20T15:20:00Z",
};

describe("the form of the landing", () => {
  it("says what the email is for, with the way to the privacy page", () => {
    renderIntl(
      <LeadForm kind="waitlist" layout="line" submitLabel="Join" label="List" privacy={privacy} />,
    );
    expect(screen.getByRole("link", { name: "How we treat your data" })).toHaveProperty(
      "href",
      expect.stringContaining("/privacy"),
    );
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });

  it("hides the field of the robots from people: out of the keyboard and of the screen readers", () => {
    const { container } = renderIntl(
      <LeadForm kind="demo" layout="panel" submitLabel="Send" label="Demo" privacy={privacy} />,
    );
    const trap = container.querySelector<HTMLInputElement>('input[name="website"]');
    expect(trap?.tabIndex).toBe(-1);
    expect(trap?.closest("[aria-hidden='true']")).not.toBeNull();
  });

  it("shows each error by its field before sending, and goes to the first one", async () => {
    const { user } = renderIntl(
      <LeadForm kind="demo" layout="panel" submitLabel="Send" label="Demo" privacy={privacy} />,
    );
    await user.click(screen.getByRole("button", { name: "Send" }));
    const email = screen.getByRole("textbox", { name: /email/i });
    expect(email.getAttribute("aria-invalid")).toBe("true");
    expect(document.activeElement).toBe(email);
    expect(mocks.send).not.toHaveBeenCalled();
  });

  it("says thank you in the same place when it was sent", async () => {
    const sent: LeadFormState = { done: true, values: { email: lead.email } };
    mocks.send.mockResolvedValue(sent);
    const { user } = renderIntl(
      <LeadForm kind="waitlist" layout="line" submitLabel="Join" label="List" privacy={privacy} />,
    );
    await user.type(screen.getByRole("textbox"), lead.email);
    await user.click(screen.getByRole("button", { name: "Join" }));
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toContain(lead.email);
    });
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});

describe("one contact", () => {
  const sheet = (
    can: { update: boolean; delete: boolean },
    onSave = vi.fn(),
    onDelete = vi.fn(),
  ) => ({
    onSave,
    onDelete,
    ...renderIntl(
      <LeadSheet
        lead={lead}
        title="Maria Rojas"
        when="December 20"
        can={can}
        pending={false}
        onClose={vi.fn()}
        onSave={onSave}
        onDelete={onDelete}
      />,
    ),
  });

  it("shows what they wrote, and saves the notes once something changed", async () => {
    const { user, onSave } = sheet({ update: true, delete: true });
    const dialog = screen.getByRole("dialog");
    expect(dialog.textContent).toContain("Can we see the calendar?");
    const save = within(dialog).getByRole("button", { name: /save/i });
    expect(save).toHaveProperty("disabled", true);
    await user.type(within(dialog).getByRole("textbox"), " Call on Thursday ");
    await user.click(save);
    expect(onSave).toHaveBeenCalledWith({ status: "new", notes: "Call on Thursday" });
  });

  it("only reads for who has no permission to change", () => {
    sheet({ update: false, delete: false });
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.queryByRole("button", { name: /delete/i })).toBeNull();
  });
});
