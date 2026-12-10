// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { LANGUAGES } from "@/lib/i18n/languages";
import type { Profile } from "../dal/profile";
import { PreferencesForm } from "./preferences-form";
import { ProfileForm } from "./profile-form";

const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: navigation.refresh }) }));
vi.mock("../actions/profile", () => ({ saveProfileAction: vi.fn() }));

const profile = {
  id: "u1",
  username: "ana",
  email: "ana@example.com",
  firstName: "Ana",
  lastName: "Rojas",
  phone: "",
  language: "en",
  avatarUrl: "",
  pendingEmail: "",
  emailStatus: "ok",
  newsEmails: true,
} as unknown as Profile;

beforeEach(() => {
  vi.clearAllMocks();
});

describe("the language in Preferences", () => {
  it("offers every language by its own name and saves the choice at once", async () => {
    const setPreference = vi.fn(() => Promise.resolve({ ok: true }));
    const { user } = renderIntl(
      <PreferencesForm
        locale="en"
        locales={LANGUAGES}
        theme="light"
        setPreference={setPreference}
      />,
    );
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    const options = await screen.findAllByRole("option");
    expect(options.map((option) => option.textContent)).toEqual([
      "English",
      "Español",
      "Português (Brasil)",
      "简体中文",
      "日本語",
    ]);
    // The name carries its language, so it is drawn and read aloud right inside a page in English
    expect(screen.getByText("简体中文")).toHaveAttribute("lang", "zh-CN");
    await user.click(screen.getByRole("option", { name: "Português (Brasil)" }));
    expect(setPreference).toHaveBeenCalledWith({ language: "pt-BR" });
    await waitFor(() => {
      expect(navigation.refresh).toHaveBeenCalled();
    });
  });

  it("with one language shows only the theme", () => {
    renderIntl(
      <PreferencesForm locale="es" locales={["es"]} theme="light" setPreference={vi.fn()} />,
      { locale: "es" },
    );
    expect(screen.getAllByRole("combobox")).toHaveLength(1);
    expect(screen.queryByText("Idioma")).toBeNull();
  });
});

describe("the language of the profile", () => {
  it("keeps a language the web has no texts for", async () => {
    const { user } = renderIntl(
      <ProfileForm profile={{ ...profile, language: "fr" }} locales={["en", "es"]} />,
    );
    await user.click(screen.getByRole("combobox", { name: "Language" }));
    expect((await screen.findAllByRole("option")).map((option) => option.textContent)).toEqual([
      "English",
      "Español",
      "fr",
    ]);
  });

  it("with one language is not shown, and saving keeps the one of the account", () => {
    const { container } = renderIntl(
      <ProfileForm profile={{ ...profile, language: "ja" }} locales={["en"]} />,
    );
    expect(screen.queryByRole("combobox", { name: "Language" })).toBeNull();
    expect(container.querySelector('input[name="language"]')).toHaveValue("ja");
  });
});
