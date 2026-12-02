// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Home } from "lucide-react";
import { renderIntl } from "../../../test/render";
import { CommandPalette, type CommandGroup } from "./command-palette";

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
