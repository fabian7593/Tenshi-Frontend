// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { PermissionInfo } from "../dal/roles";
import { renderIntl } from "../../../../test/render";
import { PermissionsEditor } from "./permissions-editor";
import { RoleForm } from "./role-form";

const save = vi.hoisted(() => vi.fn());
const create = vi.hoisted(() => vi.fn());
vi.mock("../actions/roles", () => ({
  savePermissionsAction: save,
  createRoleAction: create,
  updateRoleAction: vi.fn(),
}));

afterEach(() => {
  vi.clearAllMocks();
});

const catalog: PermissionInfo[] = [
  {
    key: "user.get_all",
    module: "users",
    name: "Ver los usuarios",
    description: "La lista de personas de la plataforma.",
    area: "platform",
    scoped: false,
    isUi: false,
  },
  {
    key: "user.update",
    module: "users",
    name: null,
    description: "Edit users",
    area: "platform",
    scoped: false,
    isUi: false,
  },
  {
    key: "document.get_all",
    module: "document",
    name: null,
    description: "List documents",
    area: "platform",
    scoped: true,
    isUi: false,
  },
  {
    key: "credit.read",
    module: "credits",
    name: null,
    description: "Read credits",
    area: "platform",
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
    expect(screen.getByRole("region", { name: "Users" })).toBeInTheDocument();
    expect(screen.getByRole("region", { name: "Documents" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: "Credits" })).not.toBeInTheDocument();
    expect(screen.getByRole("checkbox", { name: /Ver los usuarios/ })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: /user.update/ })).not.toBeChecked();
  });

  it("shows the name the backend wrote for people and never its key; without a name, the key", () => {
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
    expect(screen.queryByText("user.get_all")).not.toBeInTheDocument();
    expect(screen.getByText("Usuarios")).toBeInTheDocument();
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
    expect(screen.getByRole("combobox", { name: "Whose: document.get_all" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Save what it can do" }));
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
    const region = screen.getByRole("region", { name: "Users" });
    await user.click(within(region).getByRole("checkbox", { name: "All of this group" }));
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
    expect(screen.queryByRole("button", { name: "Save what it can do" })).not.toBeInTheDocument();
  });

  it("a permission the person does not have is shown off, with the reason; what the role has can be taken away", async () => {
    const { user } = renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog}
        initial={[{ key: "user.update", scope: "all" }]}
        modules={["users", "document"]}
        held={{ "document.get_all": "own" }}
        editable
      />,
    );
    const list = screen.getByRole("checkbox", { name: /Ver los usuarios/ });
    expect(list).toBeDisabled();
    expect(screen.getAllByText(/You do not have it, so you cannot give it/)).not.toHaveLength(0);
    const mine = screen.getByRole("checkbox", { name: /user.update/ });
    expect(mine).toBeEnabled();
    await user.click(mine);
    expect(mine).not.toBeChecked();
    save.mockResolvedValue({ ok: true });
    await user.click(screen.getByRole("checkbox", { name: /document.get_all/ }));
    await user.click(screen.getByRole("button", { name: "Save what it can do" }));
    // Held only for the own rows: it is given only for the own rows
    expect(save).toHaveBeenCalledWith("r", [{ key: "document.get_all", scope: "own" }]);
  });

  it("with companies, what works inside a company goes apart and explained", () => {
    renderIntl(
      <PermissionsEditor
        roleCode="r"
        catalog={catalog.map((item) =>
          item.module === "document" ? { ...item, area: "organization" as const } : item,
        )}
        initial={[]}
        modules={["users", "document"]}
        companies
        editable
      />,
    );
    const titles = screen.getAllByRole("heading", { level: 3 }).map((title) => title.textContent);
    expect(titles).toEqual(["On the platform", "Inside a company"]);
  });
});

describe("RoleForm", () => {
  const positions = [
    { level: 90, above: null, below: "Operations", bottom: 80 },
    { level: 45, above: "Operations", below: "Client", bottom: 10 },
    { level: 5, above: "Client", below: null, bottom: 0 },
  ];

  it("asks for a name and a place among the roles: no code and no number to know", async () => {
    create.mockResolvedValue({});
    const { user } = renderIntl(<RoleForm canManage positions={positions} superAdmin companies />);
    expect(screen.queryByLabelText(/code/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("spinbutton")).not.toBeInTheDocument();
    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Support");
    await user.click(screen.getByRole("button", { name: "Create role" }));
    const sent = create.mock.calls[0]?.[1] as FormData;
    expect(sent.get("name")).toBe("Support");
    expect(sent.get("level")).toBe("45");
    expect(sent.get("marksCompanies")).toBe("on");
  });

  it("the place among the roles takes two lines on a phone instead of being cut", () => {
    renderIntl(<RoleForm canManage positions={positions} superAdmin companies />);
    const place = screen.getByRole("combobox", { name: "Place" });
    expect(place).toHaveClass("h-auto", "[&>span:first-child]:whitespace-normal");
    expect(place).not.toHaveClass("h-[46px]");
  });

  it("only the super admin says which roles the companies may give: for the others it is not sent", async () => {
    create.mockResolvedValue({});
    const { user } = renderIntl(
      <RoleForm canManage positions={positions} superAdmin={false} companies />,
    );
    await user.type(screen.getByRole("textbox", { name: /Name/ }), "Support");
    await user.click(screen.getByRole("button", { name: "Create role" }));
    expect((create.mock.calls[0]?.[1] as FormData).get("marksCompanies")).toBeNull();
  });
});
