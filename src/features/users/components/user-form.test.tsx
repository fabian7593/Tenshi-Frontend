// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { RoleOption } from "../dal/users";
import { UserForm } from "./user-form";

const create = vi.hoisted(() => vi.fn());
vi.mock("../actions/users", () => ({ createUserAction: create, updateUserAction: vi.fn() }));

afterEach(() => {
  vi.clearAllMocks();
});

const roles: RoleOption[] = [
  { code: "client", name: "Cliente", description: "", level: 10, isDefault: true, canGive: true },
];
const LANGUAGES = ["en", "es", "pt-BR", "ja", "zh-CN"];

describe("UserForm, a new account", () => {
  it("has a language, by its name, preset to the one of whoever creates it, and sends the one chosen", async () => {
    create.mockResolvedValue({});
    const { user } = renderIntl(
      <UserForm roles={roles} language={{ preset: "es", options: LANGUAGES }} />,
      { locale: "es" },
    );
    const language = screen.getByRole("combobox", { name: "Idioma" });
    expect(language).toHaveTextContent("Español");
    expect(screen.getByLabelText("Más sobre Idioma", { exact: true })).toBeInTheDocument();
    await user.click(language);
    for (const name of ["English", "Español", "Português (Brasil)", "日本語", "简体中文"])
      expect(screen.getByRole("option", { name })).toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Português (Brasil)" }));
    await user.type(screen.getByRole("textbox", { name: /Nombre/ }), "Óscar");
    await user.type(screen.getByRole("textbox", { name: /Apellido/ }), "Paz");
    await user.type(screen.getByRole("textbox", { name: /Correo/ }), "oscar@example.com");
    await user.click(screen.getByRole("button", { name: "Crear usuario" }));
    expect((create.mock.calls[0]?.[1] as FormData).get("language")).toBe("pt-BR");
  });

  it("with only one language there is nothing to choose, and the account gets that one", async () => {
    create.mockResolvedValue({});
    const { user } = renderIntl(
      <UserForm roles={roles} language={{ preset: "es", options: ["es"] }} />,
      { locale: "es" },
    );
    expect(screen.queryByRole("combobox", { name: "Idioma" })).toBeNull();
    await user.type(screen.getByRole("textbox", { name: /Nombre/ }), "Óscar");
    await user.type(screen.getByRole("textbox", { name: /Apellido/ }), "Paz");
    await user.type(screen.getByRole("textbox", { name: /Correo/ }), "oscar@example.com");
    await user.click(screen.getByRole("button", { name: "Crear usuario" }));
    expect((create.mock.calls[0]?.[1] as FormData).get("language")).toBe("es");
  });
});
