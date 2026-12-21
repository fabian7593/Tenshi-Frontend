// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { renderIntl } from "../../../test/render";
import { Dialog } from "./dialog";
import { Field } from "./field";
import { Input } from "./input";

describe("a window with a form", () => {
  it("starts in its first field, not in the (i) of it: the note does not open alone", () => {
    renderIntl(
      <Dialog open title="New task">
        <Field label="Name" help="How you will find it." helpLabel="More about Name">
          {(control) => <Input {...control} />}
        </Field>
      </Dialog>,
    );
    expect(screen.getByRole("textbox", { name: "Name" })).toHaveFocus();
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
  });
});
