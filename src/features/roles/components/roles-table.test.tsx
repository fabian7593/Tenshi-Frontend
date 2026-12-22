// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { parseTableState } from "@/lib/table";
import { renderIntl } from "../../../../test/render";
import { ROLES_TABLE } from "../schemas";
import { RolesTable } from "./roles-table";

const remove = vi.hoisted(() => vi.fn());
vi.mock("../actions/roles", () => ({ deleteRoleAction: remove }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), refresh: vi.fn(), push: vi.fn() }),
  usePathname: () => "/platform/roles",
}));

afterEach(() => {
  vi.clearAllMocks();
});

const role = {
  code: "temp_role",
  name: "Temporada",
  description: "",
  level: 20,
  systemKey: null,
  isPublic: false,
  isDefault: false,
  isOrgAssignable: false,
  permissionCount: 0,
};

describe("RolesTable", () => {
  it("deleting a role of the platform names it in words and asks only to confirm: nothing to type", async () => {
    remove.mockResolvedValue({ ok: true });
    const { user } = renderIntl(
      <RolesTable rows={[role]} total={1} state={parseTableState({}, ROLES_TABLE)} canManage />,
      { locale: "es" },
    );
    await user.click(screen.getAllByRole("button", { name: /Temporada/ })[0] as HTMLElement);
    await user.click(screen.getByRole("menuitem", { name: "Borrar" }));
    const dialog = screen.getByRole("dialog");
    expect(
      within(dialog).getByRole("heading", { name: "¿Borrar el rol Temporada?" }),
    ).toBeVisible();
    expect(within(dialog).queryByRole("textbox")).toBeNull();
    expect(dialog).not.toHaveTextContent("temp_role");
    const confirm = within(dialog).getByRole("button", { name: "Borrar" });
    expect(confirm).toBeEnabled();
    await user.click(confirm);
    expect(remove).toHaveBeenCalledWith("temp_role");
  });
});
