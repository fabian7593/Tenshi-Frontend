// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../test/render";
import type { FieldList } from "@/lib/lists";
import { Field } from "./field";
import { ListSelect } from "./list-select";

const kinds: FieldList = {
  ready: true,
  options: [
    { value: "PET_KIND_DOG", label: "Dog", state: "active" },
    { value: "PET_KIND_CAT", label: "Cat", state: "active" },
    { value: "PET_KIND_FERRET", label: "Ferret", state: "removed" },
  ],
};

function Form({
  start = "",
  list = kinds,
  optional = false,
  error,
}: {
  start?: string;
  list?: FieldList;
  optional?: boolean;
  error?: string;
}) {
  const [value, setValue] = useState(start);
  return (
    <form data-testid="form">
      <Field label="Kind" error={error}>
        {(control) => (
          <ListSelect
            {...control}
            name="kind"
            label="Kind"
            value={value}
            onValueChange={setValue}
            list={list}
            optional={optional}
          />
        )}
      </Field>
    </form>
  );
}
const sent = () => new FormData(screen.getByTestId<HTMLFormElement>("form")).get("kind");
const offered = () => screen.getAllByRole("option").map((option) => option.textContent);

describe("ListSelect", () => {
  it("offers the active options in their order by name, and sends the code of the chosen one", async () => {
    const { user } = renderIntl(<Form />);
    const box = screen.getByRole("combobox", { name: "Kind" });
    expect(box).toHaveTextContent("Choose one");
    await user.click(box);
    expect(offered()).toEqual(["Dog", "Cat"]);
    await user.click(screen.getByRole("option", { name: "Cat" }));
    expect(box).toHaveTextContent("Cat");
    expect(sent()).toBe("PET_KIND_CAT");
  });

  it("an optional one can be left empty, and emptied again", async () => {
    const { user } = renderIntl(<Form start="PET_KIND_DOG" optional />);
    await user.click(screen.getByRole("combobox", { name: "Kind" }));
    expect(offered()).toEqual(["None", "Dog", "Cat"]);
    await user.click(screen.getByRole("option", { name: "None" }));
    expect(screen.getByRole("combobox", { name: "Kind" })).toHaveTextContent("None");
    expect(sent()).toBe("");
  });

  it("keeps a removed option where it was already chosen", async () => {
    const { user } = renderIntl(<Form start="PET_KIND_FERRET" />);
    const box = screen.getByRole("combobox", { name: "Kind" });
    expect(box).toHaveTextContent("Ferret");
    expect(sent()).toBe("PET_KIND_FERRET");
    await user.click(box);
    expect(offered()).toEqual(["Dog", "Cat", "Ferret"]);
  });

  it("says why there is nothing to choose, and who can change it", () => {
    const { unmount } = renderIntl(<Form list={{ ready: true, options: [] }} />);
    const box = screen.getByRole("combobox", { name: "Kind" });
    expect(box).toBeDisabled();
    expect(box).toHaveAccessibleDescription(/no options yet/);
    unmount();
    renderIntl(<Form list={{ ready: false, options: [] }} optional />, { locale: "es" });
    expect(screen.getByRole("combobox")).toBeDisabled();
    expect(screen.getByText(/no se pueden mostrar/i)).toBeVisible();
  });

  it("is tied to the error of its field", () => {
    renderIntl(<Form error="Kind is not valid." />);
    const box = screen.getByRole("combobox", { name: "Kind" });
    expect(box).toBeInvalid();
    expect(box).toHaveAccessibleDescription("Kind is not valid.");
  });
});
