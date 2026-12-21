// @vitest-environment jsdom
import { act, render, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { Avatar, initialsOf } from "./avatar";
import { Badge } from "./badge";
import { Card, CardContent, CardHeader, CardTitle } from "./card";
import { ConfirmDialog, Dialog } from "./dialog";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "./dropdown-menu";
import { EmptyState } from "./empty-state";
import { ErrorState } from "./error-state";
import { Field } from "./field";
import { HScroll } from "./h-scroll";
import { InlineAlert } from "./inline-alert";
import { Input } from "./input";
import { PageHeader } from "./page-header";
import { Select } from "./select";
import { Sheet } from "./sheet";
import { Skeleton } from "./skeleton";
import { toast, Toaster } from "./toast";
import { Button } from "./button";

describe("Dialog", () => {
  it("opens from its trigger with a name and a description, and Escape closes it", async () => {
    const { user } = renderIntl(
      <Dialog
        trigger={<Button>Open</Button>}
        title="Delete project"
        description="This cannot be undone."
      >
        <p>Body</p>
      </Dialog>,
    );
    await user.click(screen.getByRole("button", { name: "Open" }));
    const dialog = screen.getByRole("dialog", { name: "Delete project" });
    expect(dialog).toHaveAccessibleDescription("This cannot be undone.");
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Open" })).toHaveFocus();
  });

  it("gives the focus to the first field, not to the (i) of its label, and Escape closes it", async () => {
    const onOpenChange = vi.fn();
    const { user } = renderIntl(
      <Dialog open onOpenChange={onOpenChange} title="New client">
        <Field label="Client name" help="The name your team sees." helpLabel="About Client name">
          {(control) => <Input {...control} />}
        </Field>
      </Dialog>,
    );
    await waitFor(() => {
      expect(screen.getByRole("textbox", { name: "Client name" })).toHaveFocus();
    });
    expect(screen.getByRole("button", { name: "About Client name" })).toHaveAttribute(
      "aria-expanded",
      "false",
    );
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });

  it("has a close button with a name", async () => {
    const onOpenChange = vi.fn();
    const { user } = renderIntl(<Dialog open onOpenChange={onOpenChange} title="Title" />);
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("ConfirmDialog", () => {
  it("confirms or cancels", async () => {
    const onConfirm = vi.fn();
    const onOpenChange = vi.fn();
    const { user } = renderIntl(
      <ConfirmDialog
        open
        onOpenChange={onOpenChange}
        title="Sign out everywhere?"
        confirmLabel="Sign out"
        cancelLabel="Cancel"
        onConfirm={onConfirm}
      />,
    );
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it("shows a busy confirm button while pending", () => {
    renderIntl(
      <ConfirmDialog
        open
        title="T"
        confirmLabel="Go"
        cancelLabel="No"
        onConfirm={() => undefined}
        pending
      />,
    );
    expect(screen.getByRole("button", { name: "Go" })).toBeDisabled();
  });
});

describe("Sheet", () => {
  it("is a dialog named by its title (visible or hidden) on every side", () => {
    const { rerender } = renderIntl(
      <Sheet open onOpenChange={() => undefined} title="Main menu" side="left" hideTitle>
        <p>Items</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Main menu" })).toBeInTheDocument();
    rerender(
      <Sheet
        open
        onOpenChange={() => undefined}
        title="More"
        side="bottom"
        description="Everything"
      >
        <p>Items</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "More" })).toHaveAccessibleDescription("Everything");
    rerender(
      <Sheet open onOpenChange={() => undefined} title="Side" side="right">
        <p>Items</p>
      </Sheet>,
    );
    expect(screen.getByRole("dialog", { name: "Side" })).toBeInTheDocument();
  });
});

describe("DropdownMenu", () => {
  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button>Menu</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel>Mine</DropdownMenuLabel>
        <DropdownMenuItem>Profile</DropdownMenuItem>
        <DropdownMenuItem danger>Delete</DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuRadioGroup value="a">
          <DropdownMenuRadioItem value="a">Alpha</DropdownMenuRadioItem>
          <DropdownMenuRadioItem value="b">Beta</DropdownMenuRadioItem>
        </DropdownMenuRadioGroup>
        <DropdownMenuCheckboxItem checked>Checked</DropdownMenuCheckboxItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );

  it("opens with the keyboard, moves with the arrows and closes with Escape", async () => {
    const { user } = renderIntl(menu);
    const trigger = screen.getByRole("button", { name: "Menu" });
    trigger.focus();
    await user.keyboard("{Enter}");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Profile" })).toBeInTheDocument();
    expect(screen.getByRole("menuitemradio", { name: "Alpha" })).toBeChecked();
    expect(screen.getByRole("menuitemradio", { name: "Beta" })).not.toBeChecked();
    expect(screen.getByRole("menuitemcheckbox", { name: "Checked" })).toBeChecked();
    expect(screen.getByRole("menuitem", { name: "Profile" })).toHaveFocus();
    await user.keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitem", { name: "Delete" })).toHaveFocus();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    });
    expect(trigger).toHaveFocus();
  });
});

describe("Select", () => {
  it("has the name of its label and shows the chosen option", () => {
    renderIntl(
      <Select
        label="Language"
        value="es"
        onValueChange={() => undefined}
        options={[
          { value: "en", label: "English" },
          { value: "es", label: "Español" },
        ]}
      />,
    );
    const trigger = screen.getByRole("combobox", { name: "Language" });
    expect(trigger).toHaveTextContent("Español");
  });
});

describe("Toast", () => {
  it("shows a message that was queued and closes it", async () => {
    const { user } = renderIntl(<Toaster />);
    act(() => {
      toast({ title: "Saved", description: "All good", tone: "success" });
    });
    expect(await screen.findByText("Saved")).toBeInTheDocument();
    expect(screen.getByText("All good")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Close" })[0] as HTMLElement);
    await waitFor(() => {
      expect(screen.queryByText("Saved")).not.toBeInTheDocument();
    });
  });
});

describe("states and layout pieces", () => {
  it("Skeleton is hidden from assistive technology", () => {
    const { container } = render(<Skeleton className="h-4" />);
    expect(container.firstElementChild).toHaveAttribute("aria-hidden", "true");
  });

  it("EmptyState names the situation and offers one action", () => {
    render(
      <EmptyState
        title="Nothing here yet"
        description="Come back later"
        action={<Button>Add</Button>}
      />,
    );
    expect(screen.getByRole("heading", { name: "Nothing here yet" })).toBeInTheDocument();
    expect(screen.getByText("Come back later")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Add" })).toBeInTheDocument();
  });

  it("ErrorState is an alert with a way out and a reference", () => {
    render(
      <ErrorState
        heading="h1"
        title="We could not load this page"
        description="Try again"
        action={<Button>Try again</Button>}
        reference="abc123"
        referenceLabel="Reference:"
      />,
    );
    const alert = screen.getByRole("alert");
    expect(within(alert).getByRole("heading", { level: 1 })).toHaveTextContent("We could not");
    expect(within(alert).getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(alert).toHaveTextContent("Reference: abc123");
  });

  it("InlineAlert announces errors and warnings as alerts and the rest as status", () => {
    const { rerender } = render(<InlineAlert tone="danger">Bad</InlineAlert>);
    expect(screen.getByRole("alert")).toHaveTextContent("Bad");
    rerender(<InlineAlert tone="warning">Careful</InlineAlert>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    rerender(<InlineAlert>Note</InlineAlert>);
    expect(screen.getByRole("status")).toHaveTextContent("Note");
  });

  it("Badge, Card and PageHeader render their content", () => {
    render(
      <>
        <Badge tone="success">Active</Badge>
        <Card>
          <CardHeader>
            <CardTitle>Plan</CardTitle>
          </CardHeader>
          <CardContent>Pro</CardContent>
        </Card>
        <PageHeader title="Users" description="All people" actions={<Button>Invite</Button>} />
      </>,
    );
    expect(screen.getByText("Active")).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Plan" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { level: 1, name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Invite" })).toBeInTheDocument();
  });

  it("Avatar is an image named after the person, with initials", () => {
    render(<Avatar name="Ana Rojas" />);
    expect(screen.getByRole("img", { name: "Ana Rojas" })).toBeInTheDocument();
    expect(initialsOf("Ana Rojas")).toBe("AR");
    expect(initialsOf("  ana ")).toBe("A");
    expect(initialsOf("Ana María de la Cruz")).toBe("AC");
    expect(initialsOf("")).toBe("?");
  });
});

describe("HScroll", () => {
  const measure = (element: HTMLElement, width: number, client: number, left = 0) => {
    Object.defineProperty(element, "scrollWidth", { configurable: true, value: width });
    Object.defineProperty(element, "clientWidth", { configurable: true, value: client });
    element.scrollLeft = left;
  };

  it("uses the scroller class that hides the scrollbar and is not focusable when everything fits", () => {
    const { container } = renderIntl(
      <HScroll label="Filters">
        <span>one</span>
      </HScroll>,
    );
    const scroller = container.querySelector(".hscroll") as HTMLElement;
    expect(scroller).toHaveClass("hscroll");
    expect(scroller).not.toHaveAttribute("tabindex");
  });

  it("leaves the vertical wheel to the page, even when it has room to scroll sideways", () => {
    const { container } = renderIntl(
      <HScroll label="Table">
        <span>wide</span>
      </HScroll>,
    );
    const scroller = container.querySelector(".hscroll") as HTMLElement;
    act(() => {
      measure(scroller, 1000, 300, 100);
    });
    const wheel = new WheelEvent("wheel", { deltaY: 120, bubbles: true, cancelable: true });
    scroller.dispatchEvent(wheel);
    // Not taken (the page scrolls) and the list did not move: the sideways scroll is for Shift + wheel and the trackpad
    expect(wheel.defaultPrevented).toBe(false);
    expect(scroller.scrollLeft).toBe(100);
  });

  it("becomes keyboard reachable, named and faded at the edge that has more content", async () => {
    const { container } = renderIntl(
      <HScroll label="Filters">
        <span>wide</span>
      </HScroll>,
    );
    const scroller = container.querySelector(".hscroll") as HTMLElement;
    act(() => {
      measure(scroller, 1000, 300, 0);
      scroller.dispatchEvent(new Event("scroll"));
    });
    await waitFor(() => {
      expect(scroller).toHaveAttribute("tabindex", "0");
    });
    expect(screen.getByRole("group", { name: "Filters" })).toBe(scroller);
    expect(scroller.style.maskImage).toContain("transparent 100%");
    expect(scroller.style.maskImage).not.toContain("transparent 0");
    act(() => {
      measure(scroller, 1000, 300, 200);
      scroller.dispatchEvent(new Event("scroll"));
    });
    await waitFor(() => {
      expect(scroller.style.maskImage).toContain("transparent 0");
    });
    act(() => {
      measure(scroller, 1000, 300, 700);
      scroller.dispatchEvent(new Event("scroll"));
    });
    await waitFor(() => {
      expect(scroller.style.maskImage).not.toContain("transparent 100%");
    });
  });
});
