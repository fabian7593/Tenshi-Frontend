// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { PermissionsEditor } from "./permissions-editor";

const save = vi.hoisted(() => vi.fn());
vi.mock("../actions/roles", () => ({ savePermissionsAction: save }));

const catalog = [
  { key: "user.get_all", module: "users", description: "List users", scoped: false, isUi: false },
  { key: "user.update", module: "users", description: "Edit users", scoped: false, isUi: false },
  {
    key: "document.get_all",
    module: "document",
    description: "List documents",
    scoped: true,
    isUi: false,
  },
  {
    key: "credit.read",
    module: "credits",
    description: "Read credits",
    scoped: false,
    isUi: false,
  },
];

describe("PermissionsEditor", () => {
  it("groups by module and shows only the modules that are on", () => {
    renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog}
        initial={[{ key: "user.get_all", scope: "all" }]}
        modules={["users", "document"]}
        editable
      />,
    );
    expect(screen.getByRole("region", { name: "users" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "document" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "credits" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /user.get_all/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /user.update/ })).not.toBeChecked();
  });

  it("saves the choice, keeps the permissions of modules that are off, and shows a refusal", async () => {
    save.mockResolvedValue({
      error: "backend",
      backend: { kind: "refused", reason: "permission_not_held" },
    });
    const { user } = renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog}
        initial={[{ key: "credit.read", scope: "all" }]}
        modules={["users", "document"]}
        editable
      />,
    );
    await user.click(screen.getByRole("checkbox", { name: /user.update/ }));
    await user.click(screen.getByRole("checkbox", { name: /document.get_all/ }));
    expect(screen.getByRole("combobox", { name: "Scope of document.get_all" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save permissions" }));
    expect(save).toHaveBeenCalledWith("r", [
      { key: "credit.read", scope: "all" },
      { key: "user.update", scope: "all" },
      { key: "document.get_all", scope: "all" },
    ]);
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You cannot give a permission you do not have.",
    );
  });

  it("selects a whole module and is read only for a role that cannot be edited", async () => {
    const { user, unmount } = renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog}
        initial={[]}
        modules={["users"]}
        editable
      />,
    );
    const region = screen.getByRole("region", { name: "users" });
    await user.click(within(region).getByRole("checkbox", { name: "Select the module" }));
    expect(within(region).getByRole("checkbox", { name: /user.update/ })).toBeChecked();
    unmount();
    renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog}
        initial={[]}
        modules={["users"]}
        editable={false}
      />,
    );
    expect(screen.getByRole("checkbox", { name: /user.update/ })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Save permissions" })).not.toBeInTheDocument();
  });
});
