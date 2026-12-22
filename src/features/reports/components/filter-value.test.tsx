// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { useState } from "react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { CatalogField, ReportFilter } from "../rules";
import { FilterValueField } from "./filter-value";

const NAMES =
  "Austria Belgium Canada Chile Cuba Denmark Ecuador France Ghana Haiti Italy Japan Kenya";
const country = {
  name: "country",
  label: "Country",
  type: "choice",
  choices: NAMES.split(" ").map((label) => ({ value: label.slice(0, 2).toUpperCase(), label })),
  sensitive: false,
} as CatalogField;

function Box({ field, seen }: { field: CatalogField; seen: (value: unknown) => void }) {
  const [filter, setFilter] = useState<ReportFilter>({ field: field.name, op: "is", value: null });
  return (
    <FilterValueField
      field={field}
      filter={filter}
      label="Value"
      onChange={(value) => {
        seen(value);
        setFilter({ ...filter, value });
      }}
    />
  );
}

describe("the value of a condition", () => {
  beforeAll(() => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.stubGlobal(
      "ResizeObserver",
      class {
        observe = vi.fn();
        unobserve = vi.fn();
        disconnect = vi.fn();
      },
    );
  });

  it("is searched by name in a long list, several may be picked, and nobody types a code", async () => {
    const seen = vi.fn();
    const { user } = renderIntl(<Box field={country} seen={seen} />);
    expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    await user.click(screen.getByRole("combobox", { name: "Value" }));
    await user.click(screen.getByRole("option", { name: "Japan" }));
    expect(seen).toHaveBeenLastCalledWith(["JA"]);
    await user.click(screen.getByRole("combobox", { name: "Value" }));
    expect(screen.queryByRole("option", { name: "Japan" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("option", { name: "Chile" }));
    expect(seen).toHaveBeenLastCalledWith(["JA", "CH"]);
    await user.click(screen.getByRole("button", { name: /Japan/ }));
    expect(seen).toHaveBeenLastCalledWith(["CH"]);
  });

  it("is a box for each one in a short list", () => {
    renderIntl(
      <Box field={{ ...country, choices: country.choices!.slice(0, 3) }} seen={vi.fn()} />,
    );
    expect(screen.getAllByRole("checkbox")).toHaveLength(3);
  });
});
