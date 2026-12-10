// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { PermissionsEditor } from "./permissions-editor";

const save = vi.hoisted(() => vi.fn());
vi.mock("../actions/roles", () => ({ savePermissionsAction: save }));

const catalog = [
  {
    key: "user.get_all",
    module: "users",
    name: "Ver los usuarios",
    description: "La lista de personas de la plataforma.",
    scoped: false,
    isUi: false,
  },
  {
    key: "user.update",
    module: "users",
    name: null,
    description: "Edit users",
    scoped: false,
    isUi: false,
  },
  {
    key: "document.get_all",
    module: "document",
    name: null,
    description: "List documents",
    scoped: true,
    isUi: false,
  },
  {
    key: "credit.read",
    module: "credits",
    name: null,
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

  it("shows the name the backend wrote for people, with the key beside it; without a name, the key", () => {
    renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog}
        initial={[]}
        modules={["users"]}
        editable
      />,
      { locale: "es" },
    );
    expect(screen.getByRole("checkbox", { name: /^Ver los usuarios/ })).toBeInTheDocument();
    expect(screen.getByText("user.get_all")).toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /^user\.update/ })).toBeInTheDocument();
    expect(screen.getAllByText("user.update")).toHaveLength(1);
  });

  it("does not say the same line twice when the description only repeats the name", () => {
    renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog.map((item) => ({ ...item, name: item.description }))}
        initial={[]}
        modules={["users"]}
        editable
      />,
    );
    expect(screen.getAllByText("Edit users")).toHaveLength(1);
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
