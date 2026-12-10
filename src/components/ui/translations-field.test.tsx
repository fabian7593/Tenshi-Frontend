// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../test/render";
import { translationsDraft, type Translations } from "@/lib/i18n/translations";
import { TranslationsField } from "./translations-field";

function Host({
  languages = ["en", "es", "ja"],
  saved = {},
  fields,
}: {
  languages?: readonly string[];
  saved?: Translations;
  fields?: readonly ("name" | "description")[];
}) {
  const [value, setValue] = useState(translationsDraft(saved, languages));
  return (
    <>
      <TranslationsField
        languages={languages}
        value={value}
        onChange={setValue}
        original={{ name: "Team", description: "For a team" }}
        {...(fields === undefined ? {} : { fields })}
      />
      <output>{JSON.stringify(value.es)}</output>
    </>
  );
}

describe("TranslationsField", () => {
  it("has a tab per language, and says which text people read where there is none", async () => {
    const user = userEvent.setup();
    renderIntl(<Host saved={{ ja: { name: "チーム" } }} />);
    // The default language goes last: the original is written in it, so there is nothing to translate
    expect(screen.getAllByRole("tab")).toHaveLength(3);
    expect(screen.getAllByRole("tab").at(-1)).toHaveAccessibleName("English (original text)");
    const spanish = screen.getByRole("tab", { name: /^Español/ });
    expect(spanish).toHaveTextContent("not translated");
    await user.click(spanish);
    expect(screen.getByText("Empty: people read the original, “Team”.")).toBeInTheDocument();

    await user.type(screen.getByLabelText("Name (Español)"), "Equipo");
    expect(screen.queryByText("Empty: people read the original, “Team”.")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent('{"name":"Equipo","description":""}');
    // Another tab keeps what was written
    await user.click(screen.getByRole("tab", { name: /^日本語/ }));
    expect(screen.getByLabelText("Name (日本語)")).toHaveValue("チーム");
    await user.click(spanish);
    expect(screen.getByLabelText("Name (Español)")).toHaveValue("Equipo");
  });

  it("asks only for what can be translated, and for nothing with one language", () => {
    const { unmount } = renderIntl(<Host fields={["name"]} />);
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    unmount();
    renderIntl(<Host languages={["en"]} />);
    expect(screen.queryByTestId("translations")).toBeNull();
  });
});
