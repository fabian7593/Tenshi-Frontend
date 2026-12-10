// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";
import { Toaster } from "@/components/ui";
import { LANGUAGES } from "@/lib/i18n/languages";
import { LanguageMenu } from "./language-menu";

const navigation = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: navigation.refresh }) }));

beforeEach(() => {
  vi.clearAllMocks();
});

describe("LanguageMenu", () => {
  it("names each language in its own language, whatever the language of the page", async () => {
    const { user } = renderIntl(
      <LanguageMenu locale="ja" locales={LANGUAGES} setPreference={vi.fn()} />,
      { locale: "ja" },
    );
    await user.click(screen.getByRole("button", { name: "言語: 日本語" }));
    const items = await screen.findAllByRole("menuitemradio");
    expect(items.map((item) => [item.textContent, item.getAttribute("lang")])).toEqual([
      ["English", "en"],
      ["Español", "es"],
      ["Português (Brasil)", "pt-BR"],
      ["简体中文", "zh-CN"],
      ["日本語", "ja"],
    ]);
    expect(screen.getByRole("menuitemradio", { name: "日本語" })).toBeChecked();
  });

  it("saves the choice and renders the page again; the current one saves nothing", async () => {
    const setPreference = vi.fn(() => Promise.resolve({ ok: true }));
    const { user } = renderIntl(
      <LanguageMenu locale="en" locales={["en", "pt-BR"]} setPreference={setPreference} />,
    );
    await user.click(screen.getByRole("button", { name: "Language: English" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "English" }));
    expect(setPreference).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Language: English" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Português (Brasil)" }));
    expect(setPreference).toHaveBeenCalledWith({ language: "pt-BR" });
    await waitFor(() => {
      expect(navigation.refresh).toHaveBeenCalled();
    });
  });

  it("says when the choice could not be saved", async () => {
    const { user } = renderIntl(
      <>
        <LanguageMenu
          locale="en"
          locales={["en", "es"]}
          setPreference={() => Promise.resolve({ ok: false })}
        />
        <Toaster />
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Language: English" }));
    await user.click(await screen.findByRole("menuitemradio", { name: "Español" }));
    expect(await screen.findByText(/could not be saved/)).toBeInTheDocument();
  });

  it("is not there with a single language: there is nothing to choose", () => {
    renderIntl(<LanguageMenu locale="es" locales={["es"]} setPreference={vi.fn()} />);
    expect(screen.queryByRole("button")).toBeNull();
  });
});
