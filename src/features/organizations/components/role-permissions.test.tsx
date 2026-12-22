// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PermissionGroup, Scope } from "../roles-rules";
import { RolePermissions } from "./role-permissions";

const groups: PermissionGroup[] = [
  {
    module: "ai",
    items: [
      {
        key: "ai.chat",
        name: "Open a conversation with the AI",
        description: "Ask the AI about the data of the company",
        scoped: true,
        canGive: "all",
      },
    ],
  },
];

describe("RolePermissions", () => {
  const show = (chosen: Map<string, Scope>) =>
    renderIntl(<RolePermissions groups={groups} chosen={chosen} onChange={vi.fn()} />);

  it("names each group by the name of its module, not from its code", () => {
    show(new Map());
    expect(within(screen.getByTestId("group-ai")).queryByText("Ai")).toBeNull();
  });

  it("puts the choice of «everything» or «their own» under the text on a phone, so the text keeps the row", () => {
    show(new Map([["ai.chat", "all"]]));
    const row = screen.getByTestId("permission-ai.chat");
    const scope = within(row).getByTestId("permission-scope");
    // Under 640 px it takes both columns (a line of its own); from 640 px it goes back under the switch
    expect(scope.className.split(" ")).toEqual(
      expect.arrayContaining(["col-span-2", "sm:col-span-1", "sm:col-start-2"]),
    );
    expect(row.className.split(" ")).toContain("grid");
  });
});
