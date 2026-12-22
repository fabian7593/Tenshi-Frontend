// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { DEFAULT_PASSWORD_POLICY } from "@/lib/validation";
import { Checkbox } from "./checkbox";
import { ConfirmDialog } from "./dialog";
import { Pagination } from "./pagination";
import { PasswordChecklist } from "./password-checklist";
import { Stepper } from "./stepper";
import { Switch } from "./switch";
import { TabNav } from "./tab-nav";
import { Textarea } from "./textarea";

vi.mock("next/navigation", () => ({ usePathname: () => "/account/security" }));

describe("PasswordChecklist", () => {
  it("lists the five rules and ticks them as the password grows, announcing politely", () => {
    const { rerender } = renderIntl(<PasswordChecklist password="" />);
    const list = screen.getByRole("list");
    expect(list).toHaveAttribute("aria-live", "polite");
    const items = within(list).getAllByRole("listitem");
    expect(items).toHaveLength(5);
    expect(items.every((item) => item.getAttribute("data-met") === "false")).toBe(true);
    expect(within(list).getAllByText("missing")).toHaveLength(5);
    rerender(<PasswordChecklist password="Abcdef1!" />);
    expect(items.every((item) => item.getAttribute("data-met") === "true")).toBe(true);
    rerender(<PasswordChecklist password="abcdefgh" />);
    expect(screen.getByText("A lowercase letter").closest("li")).toHaveAttribute(
      "data-met",
      "true",
    );
    expect(screen.getByText("An uppercase letter").closest("li")).toHaveAttribute(
      "data-met",
      "false",
    );
  });

  it("shows only the rules the policy turns on, with its numbers, and the notes of the server rules", () => {
    renderIntl(
      <PasswordChecklist
        password="abc"
        policy={{
          ...DEFAULT_PASSWORD_POLICY,
          minLength: 12,
          requireUppercase: false,
          requireSymbol: false,
          blocksPersonalInfo: true,
          blocksCommonPasswords: true,
        }}
      />,
    );
    expect(screen.getAllByRole("listitem")).toHaveLength(5);
    expect(screen.getByText("12 to 128 characters")).toBeInTheDocument();
    expect(screen.queryByText("An uppercase letter")).not.toBeInTheDocument();
    expect(screen.getByText("Not your name or email")).toBeInTheDocument();
    expect(screen.getByText("Not a common password")).toBeInTheDocument();
  });

  it("speaks Spanish", () => {
    renderIntl(<PasswordChecklist password="x" />, { locale: "es" });
    expect(screen.getByText("Tu contraseña necesita")).toBeInTheDocument();
  });
});

describe("Stepper", () => {
  it("marks the current step and names the list", () => {
    renderIntl(
      <Stepper
        label="Setup steps"
        current={1}
        steps={[
          { id: "a", label: "Scan" },
          { id: "b", label: "Confirm" },
          { id: "c", label: "Save" },
        ]}
      />,
    );
    const list = screen.getByRole("list", { name: "Setup steps" });
    const items = within(list).getAllByRole("listitem");
    expect(items[1]).toHaveAttribute("aria-current", "step");
    expect(items[0]).not.toHaveAttribute("aria-current");
  });
});

describe("Pagination", () => {
  it("shows the range, moves between pages and changes the size", async () => {
    const onPageChange = vi.fn();
    const onSizeChange = vi.fn();
    const { user } = renderIntl(
      <Pagination
        page={2}
        pageCount={3}
        total={60}
        size={25}
        sizes={[10, 25, 50]}
        onPageChange={onPageChange}
        onSizeChange={onSizeChange}
      />,
    );
    expect(screen.getByRole("navigation", { name: "Pagination" })).toBeInTheDocument();
    expect(screen.getByText("Showing 26 to 50 of 60")).toBeInTheDocument();
    expect(screen.getByText("Page 2 of 3")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Next page" }));
    await user.click(screen.getByRole("button", { name: "Previous page" }));
    expect(onPageChange).toHaveBeenNthCalledWith(1, 3);
    expect(onPageChange).toHaveBeenNthCalledWith(2, 1);
    expect(screen.getByRole("combobox", { name: "Rows per page" })).toBeInTheDocument();
  });

  it("disables the edges and everything while it works", () => {
    const noop = vi.fn();
    const { rerender } = renderIntl(
      <Pagination
        page={1}
        pageCount={1}
        total={0}
        size={25}
        sizes={[25]}
        onPageChange={noop}
        onSizeChange={noop}
      />,
    );
    expect(screen.getByRole("button", { name: "Previous page" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
    expect(screen.getByText("Showing 0 to 0 of 0")).toBeInTheDocument();
    rerender(
      <Pagination
        page={1}
        pageCount={3}
        total={60}
        size={30}
        sizes={[25]}
        disabled
        onPageChange={noop}
        onSizeChange={noop}
      />,
    );
    expect(screen.getByRole("button", { name: "Next page" })).toBeDisabled();
  });
});

describe("Checkbox, Switch and Textarea", () => {
  it("a checkbox has its label and a hint, and toggles", async () => {
    const { user } = renderIntl(<Checkbox label="Accept" hint="Optional" />);
    const box = screen.getByRole("checkbox", { name: /Accept/ });
    await user.click(box);
    expect(box).toBeChecked();
    expect(screen.getByText("Optional")).toBeInTheDocument();
  });

  it("a switch is a switch with a name and flips with the keyboard", async () => {
    const onChange = vi.fn();
    const { user } = renderIntl(<Switch label="News" checked={false} onCheckedChange={onChange} />);
    const control = screen.getByRole("switch", { name: "News" });
    expect(control).toHaveAttribute("aria-checked", "false");
    control.focus();
    await user.keyboard(" ");
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it("a textarea marks itself invalid", () => {
    renderIntl(<Textarea aria-label="Bio" invalid />);
    expect(screen.getByRole("textbox", { name: "Bio" })).toHaveAttribute("aria-invalid", "true");
  });
});

describe("TabNav", () => {
  it("marks the current section and the exact first tab", () => {
    renderIntl(
      <TabNav
        label="Account sections"
        items={[
          { href: "/account", label: "Profile", exact: true },
          { href: "/account/security", label: "Security" },
        ]}
      />,
    );
    expect(screen.getByRole("link", { name: "Security" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("link", { name: "Profile" })).not.toHaveAttribute("aria-current");
    expect(screen.getByRole("navigation", { name: "Account sections" })).toBeInTheDocument();
  });

  it("shows a count on a tab, with a name a screen reader can read, and none without it", () => {
    renderIntl(
      <TabNav
        label="Account sections"
        items={[
          { href: "/account", label: "Profile", exact: true },
          {
            href: "/account/companies",
            label: "Companies",
            badge: { count: 2, label: "Companies (2 pending invitations)" },
          },
        ]}
      />,
    );
    const tab = screen.getByRole("link", { name: "Companies (2 pending invitations)" });
    expect(within(tab).getByTestId("tab-badge")).toHaveTextContent("2");
    expect(screen.getByRole("link", { name: "Profile" }).querySelector("[data-testid]")).toBeNull();
  });

  describe("when the tabs do not fit", () => {
    const sections = ["Profile", "Security", "Sessions", "Connected"].map((label, index) => ({
      href: index === 0 ? "/account" : `/account/${label.toLowerCase()}`,
      label,
      exact: index === 0,
    }));
    const inWidth = (frame: number) => {
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockReturnValue(
        DOMRect.fromRect({ width: 100, height: 44 }),
      );
      vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(frame);
    };
    afterEach(() => {
      vi.restoreAllMocks();
    });

    it("a button opens every tab in a list, with the current one marked", async () => {
      inWidth(300);
      const { user } = renderIntl(<TabNav label="Account sections" items={sections} />);
      await user.click(screen.getByRole("button", { name: "All" }));
      const list = screen.getByRole("menu");
      expect(within(list).getAllByRole("menuitem")).toHaveLength(4);
      expect(within(list).getByRole("menuitem", { name: "Connected" })).toHaveAttribute(
        "href",
        "/account/connected",
      );
      expect(within(list).getByRole("menuitem", { name: "Security" })).toHaveAttribute(
        "aria-current",
        "page",
      );
    });

    it("keeps the current tab in sight when the window becomes narrower", () => {
      inWidth(900);
      const resized: (() => void)[] = [];
      vi.stubGlobal(
        "ResizeObserver",
        class {
          constructor(callback: () => void) {
            resized.push(callback);
          }
          observe() {}
          disconnect() {}
        },
      );
      renderIntl(<TabNav label="Account sections" items={sections} />);
      const strip = screen.getByRole("link", { name: "Security" }).closest<HTMLElement>(".hscroll");
      expect(strip).not.toBeNull();
      // Now the strip is 150 px wide, and the current tab is beyond its right edge
      vi.spyOn(Element.prototype, "scrollWidth", "get").mockReturnValue(400);
      vi.spyOn(Element.prototype, "clientWidth", "get").mockReturnValue(150);
      vi.spyOn(Element.prototype, "getBoundingClientRect").mockImplementation(function (
        this: Element,
      ) {
        if (this.getAttribute("aria-current") === "page")
          return DOMRect.fromRect({ x: 200, width: 100 });
        return DOMRect.fromRect({ x: 0, width: 150 });
      });
      for (const callback of resized) callback();
      expect(strip?.scrollLeft).toBe(174);
      vi.unstubAllGlobals();
    });

    it("there is no button when they all fit", () => {
      inWidth(900);
      renderIntl(<TabNav label="Account sections" items={sections} />);
      expect(screen.queryByRole("button", { name: "All" })).toBeNull();
    });
  });
});

describe("ConfirmDialog with typed confirmation", () => {
  it("keeps the button off until the exact text is typed, and passes it on", async () => {
    const onConfirm = vi.fn();
    const { user } = renderIntl(
      <ConfirmDialog
        open
        title="Delete your account?"
        confirmLabel="Delete"
        cancelLabel="Cancel"
        confirmText="ana@example.com"
        onConfirm={onConfirm}
        error="Refused"
      />,
    );
    const dialog = screen.getByRole("dialog", { name: "Delete your account?" });
    const confirm = within(dialog).getByRole("button", { name: "Delete" });
    expect(confirm).toBeDisabled();
    const box = within(dialog).getByLabelText("Type ana@example.com to confirm");
    await user.type(box, "ana@example.co");
    expect(confirm).toBeDisabled();
    await user.type(box, "m");
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(onConfirm).toHaveBeenCalledWith("ana@example.com");
    expect(within(dialog).getByRole("alert")).toHaveTextContent("Refused");
  });

  it("without typed text the button is on at once", () => {
    renderIntl(
      <ConfirmDialog open title="Sure?" confirmLabel="Yes" cancelLabel="No" onConfirm={vi.fn()} />,
    );
    expect(screen.getByRole("button", { name: "Yes" })).toBeEnabled();
  });
});
