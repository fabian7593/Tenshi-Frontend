// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Home } from "lucide-react";
import { renderIntl } from "../../../test/render";
import { CommandPalette, type CommandFound, type CommandGroup } from "./command-palette";

const groups: CommandGroup[] = [
  {
    id: "app",
    heading: "Workspace",
    items: [{ id: "/app", label: "Home", icon: Home }],
  },
  {
    id: "platform",
    heading: "Platform",
    items: [
      { id: "/platform", label: "Overview" },
      { id: "/platform/users", label: "Users", keywords: ["people"] },
    ],
  },
];

describe("CommandPalette", () => {
  it("is a dialog with a search box and the commands it was given", () => {
    renderIntl(
      <CommandPalette
        open
        onOpenChange={() => undefined}
        groups={groups}
        onSelect={() => undefined}
      />,
    );
    expect(screen.getByRole("dialog", { name: "Command palette" })).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Search a screen or run a command" }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Home",
      "Overview",
      "Users",
    ]);
  });

  it("filters while typing (also by keywords) and runs the chosen command with Enter", async () => {
    const onSelect = vi.fn();
    const { user } = renderIntl(
      <CommandPalette open onOpenChange={() => undefined} groups={groups} onSelect={onSelect} />,
    );
    await user.type(screen.getByRole("combobox"), "people");
    expect(screen.getAllByRole("option")).toHaveLength(1);
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "/platform/users" }));
  });

  it("moves with the arrow keys and says when nothing matches", async () => {
    const onSelect = vi.fn();
    const { user } = renderIntl(
      <CommandPalette open onOpenChange={() => undefined} groups={groups} onSelect={onSelect} />,
    );
    await user.keyboard("{ArrowDown}{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "/platform" }));
    await user.type(screen.getByRole("combobox"), "zzzz");
    expect(screen.getByText("Nothing matches your search.")).toBeInTheDocument();
  });

  it("closes with Escape", async () => {
    const onOpenChange = vi.fn();
    const { user } = renderIntl(
      <CommandPalette
        open
        onOpenChange={onOpenChange}
        groups={groups}
        onSelect={() => undefined}
      />,
    );
    await user.keyboard("{Escape}");
    expect(onOpenChange).toHaveBeenCalledWith(false);
  });
});

describe("CommandPalette with what somebody else found", () => {
  const ask = { id: "ask", label: "Ask the AI: “users”", detail: "With your sources" };
  const source = { id: "source-1", label: "returns.pdf", detail: "Within 7 days." };
  const found = (over: Partial<CommandFound> = {}): CommandFound => ({
    top: [ask],
    groups: [],
    note: null,
    ...over,
  });
  const palette = (more: CommandFound | null, onSelect = vi.fn()) => (
    <CommandPalette
      open
      onOpenChange={() => undefined}
      groups={groups}
      onSelect={onSelect}
      found={more}
    />
  );
  const lit = () => screen.getByRole("option", { selected: true }).textContent;

  it("shows it over the commands, and Enter still goes to the first command", async () => {
    const onSelect = vi.fn();
    const { user } = renderIntl(palette(found(), onSelect));
    await user.type(screen.getByRole("combobox"), "users");
    expect(screen.getAllByRole("option").map((option) => option.textContent)).toEqual([
      "Ask the AI: “users”With your sources",
      "Users",
    ]);
    expect(lit()).toBe("Users");
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ id: "/platform/users" }));
    await user.keyboard("{ArrowUp}{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith(ask);
  });

  it("lights what was found when no command matches, also when it arrives later", async () => {
    const { user, rerender } = renderIntl(palette(found({ top: [], note: "Looking" })));
    await user.type(screen.getByRole("combobox"), "zzzz");
    expect(screen.queryByRole("option")).toBeNull();
    expect(screen.queryByText("Nothing matches your search.")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Looking");
    rerender(
      palette(found({ top: [], groups: [{ id: "s", heading: "By meaning", items: [source] }] })),
    );
    expect(lit()).toBe("returns.pdfWithin 7 days.");
  });

  it("adds what arrives under the commands and keeps the light where the person is", async () => {
    const { user, rerender } = renderIntl(palette(found({ note: "Looking" })));
    await user.type(screen.getByRole("combobox"), "e");
    await user.keyboard("{ArrowDown}");
    const before = screen.getAllByRole("option").map((option) => option.textContent);
    const where = lit();
    rerender(
      palette(
        found({
          groups: [{ id: "s", heading: "By meaning", items: [source] }],
          heard: "1 result",
        }),
      ),
    );
    const after = screen.getAllByRole("option").map((option) => option.textContent);
    expect(after).toEqual([...before, "returns.pdfWithin 7 days."]);
    expect(lit()).toBe(where);
    expect(screen.getByRole("status")).toHaveTextContent("1 result");
  });

  it("says its own words when no command matches", async () => {
    const { user } = renderIntl(palette(found({ top: [], empty: "Other plans search more" })));
    await user.type(screen.getByRole("combobox"), "zzzz");
    expect(screen.getByText("Other plans search more")).toBeInTheDocument();
  });
});
