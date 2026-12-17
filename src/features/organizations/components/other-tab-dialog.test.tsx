// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { LANGUAGES } from "@/lib/i18n/languages";
import type { TabState } from "@/lib/drawn-for/browser";
import type { Change } from "@/lib/drawn-for/change";

const tab = vi.hoisted((): { state: unknown } => ({ state: null }));
const goBack = vi.hoisted(() => vi.fn<() => Promise<boolean>>());
vi.mock("@/lib/drawn-for/browser", () => ({
  goBack,
  subscribeTab: () => () => undefined,
  tabState: () => tab.state,
  calmTab: () => tab.state,
}));
const { OtherTabDialog } = await import("./other-tab-dialog");

const changed = (change: Change | null, refused = false) => {
  tab.state = { change, refused } satisfies TabState;
};
const globex: Change = { kind: "company", company: "Globex", canGoBack: true };
const buttons = () => screen.getAllByRole("button").map((button) => button.textContent);

beforeEach(() => {
  goBack.mockResolvedValue(true);
});

describe("the window of a tab that fell behind", () => {
  it("is not there while nothing changed", () => {
    changed(null);
    renderIntl(<OtherTabDialog companyName="Acme" />);
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("says the company of the other tab and of this one, with a way for each", async () => {
    changed(globex);
    const { user } = renderIntl(<OtherTabDialog companyName="Acme" />, { locale: "es" });
    const dialog = screen.getByRole("alertdialog", { name: "Cambiaste a Globex en otra pestaña" });
    expect(dialog).toHaveTextContent("Esta pestaña todavía muestra Acme");
    expect(dialog).not.toHaveTextContent("No se hizo ni se cobró nada.");
    expect(buttons()).toEqual(["Volver a Acme", "Seguir en Globex"]);
    await user.keyboard("{Escape}");
    expect(screen.getByRole("alertdialog")).toBeVisible();
    await user.click(screen.getByRole("button", { name: "Volver a Acme" }));
    expect(goBack).toHaveBeenCalledTimes(1);
  });

  it("calms the person when the server refused something", () => {
    changed(globex, true);
    renderIntl(<OtherTabDialog companyName="Acme" />);
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Nothing was done or charged.");
  });

  it("says when it could not go back, and leaves the other way", async () => {
    goBack.mockResolvedValue(false);
    changed(globex);
    const { user } = renderIntl(<OtherTabDialog companyName="Acme" />);
    await user.click(screen.getByRole("button", { name: "Back to Acme" }));
    expect(await screen.findByText("We could not go back to Acme")).toBeVisible();
    expect(buttons()).toEqual(["Continue in Globex"]);
  });

  it("has its own words for a support visit, another account and a closed session", () => {
    const cases: [Change, string | null, string, string[]][] = [
      [
        { kind: "support", company: "Globex", canGoBack: true },
        null,
        "You entered Globex as support in another tab",
        ["Leave support", "Continue in Globex"],
      ],
      [{ kind: "support_ended" }, "Acme", "The support visit ended", ["Continue"]],
      [{ kind: "no_company" }, "Acme", "You are no longer in Acme", ["Continue"]],
      [
        { kind: "account", person: "marta@example.com" },
        "Acme",
        "You signed in as marta@example.com in another tab",
        ["Continue"],
      ],
      [{ kind: "signed_out", here: true }, "Acme", "Your session was closed", ["Sign in"]],
      [{ kind: "signed_out", here: false }, "Acme", "Your session ended", ["Sign in"]],
      [{ kind: "unknown" }, "Acme", "This page is out of date", ["Reload"]],
    ];
    for (const [change, page, title, ways] of cases) {
      changed(change);
      const { unmount } = renderIntl(<OtherTabDialog companyName={page} />);
      expect(screen.getByRole("alertdialog", { name: title })).toBeVisible();
      expect(buttons()).toEqual(ways);
      unmount();
    }
  });

  it("only says another tab closed the session when that is known", () => {
    const another = /in another tab of this browser/;
    changed({ kind: "signed_out", here: true });
    const { unmount } = renderIntl(<OtherTabDialog companyName="Acme" />);
    expect(screen.getByText(another)).toBeVisible();
    unmount();
    changed({ kind: "signed_out", here: false });
    renderIntl(<OtherTabDialog companyName="Acme" />);
    expect(screen.queryByText(another)).toBeNull();
    expect(screen.getByText("Sign in again to go on.")).toBeVisible();
  });

  it("speaks every language", () => {
    changed(globex, true);
    for (const locale of LANGUAGES) {
      const { unmount } = renderIntl(<OtherTabDialog companyName="Acme" />, { locale });
      const dialog = screen.getByRole("alertdialog");
      expect(dialog).toHaveTextContent("Globex");
      expect(dialog).toHaveTextContent("Acme");
      expect(dialog).not.toHaveTextContent("otherTab");
      unmount();
    }
  });
});
