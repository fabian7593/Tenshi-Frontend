// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { InstructionsView } from "../sources-rules";

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("../actions/sources", () => ({ saveInstructionsAction: save }));

import { InstructionsEditor } from "./instructions-editor";

const view = (over: Partial<InstructionsView> = {}): InstructionsView => ({
  space: {
    text: "",
    updatedBy: null,
    updatedDate: null,
    canEdit: true,
    sharedWithClients: null,
    maxChars: 4000,
    tokens: 0,
  },
  agency: null,
  mine: { text: "", updatedDate: null, maxChars: 1500, tokens: 0 },
  tokensPerMessage: 0,
  ...over,
});

describe("the instructions of the chat", () => {
  beforeEach(() => {
    save.mockReset();
  });

  it("writes those of the company, and says it kept them in the text of the box", async () => {
    const saved = view({
      space: { ...view().space!, text: "We are a bakery.", tokens: 12 },
      tokensPerMessage: 12,
    });
    save.mockResolvedValue({ ok: true, view: saved });
    renderIntl(<InstructionsEditor initial={view()} kind="company" />);
    const company = screen.getByLabelText("Of the company");
    const [saveCompany] = screen.getAllByRole("button", { name: "Save" });
    expect(saveCompany).toBeDisabled();
    fireEvent.change(company, { target: { value: "  We are a bakery.  " } });
    fireEvent.click(saveCompany!);
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({ scope: "space", text: "We are a bakery." });
    });
    await waitFor(() => {
      expect(company).toHaveValue("We are a bakery.");
    });
    // Words, not what only a machine counts
    expect(document.body).not.toHaveTextContent(/token/);
    // A plain company has nothing to share
    expect(screen.queryByRole("switch")).toBeNull();
  });

  it("gives an agency an example of an agency, not of a bakery", () => {
    renderIntl(
      <InstructionsEditor
        initial={view({ space: { ...view().space!, sharedWithClients: false } })}
        kind="agency"
      />,
    );
    expect(screen.getByLabelText("Of the agency")).toHaveAttribute(
      "placeholder",
      expect.stringContaining("marketing agency"),
    );
  });

  it("refuses a text over the limit before sending it", () => {
    renderIntl(
      <InstructionsEditor
        initial={view({ mine: { text: "", updatedDate: null, maxChars: 10, tokens: 0 } })}
        kind="company"
      />,
    );
    fireEvent.change(screen.getByLabelText("Mine"), { target: { value: "far too long a text" } });
    expect(screen.getByText("19 of 10 characters")).toHaveClass("text-danger");
    expect(screen.getAllByRole("button", { name: "Save" })[1]).toBeDisabled();
  });

  it("shows those of the space read only to who may not change them, and the agency's", () => {
    renderIntl(
      <InstructionsEditor
        initial={view({
          space: { ...view().space!, text: "Client rules.", canEdit: false, tokens: 5 },
          agency: { text: "Agency tone.", tokens: 4 },
        })}
        kind="client"
      />,
    );
    expect(screen.getByText("Client rules.")).toBeInTheDocument();
    expect(screen.getByText("Agency tone.")).toBeInTheDocument();
    expect(screen.queryByLabelText("Of this space")).toBeNull();
    // Only my own can be written
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
  });

  it("lets an agency share its instructions with its clients", async () => {
    save.mockResolvedValue({
      ok: true,
      view: view({ space: { ...view().space!, text: "Agency.", sharedWithClients: true } }),
    });
    renderIntl(
      <InstructionsEditor
        initial={view({ space: { ...view().space!, text: "Agency.", sharedWithClients: false } })}
        kind="agency"
      />,
    );
    fireEvent.click(screen.getByRole("switch", { name: "Share with my clients" }));
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[0]!);
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({ scope: "space", text: "Agency.", shared: true });
    });
  });

  it("sends my own instructions as mine, not the company's", async () => {
    save.mockResolvedValue({ error: { kind: "forbidden" } });
    renderIntl(<InstructionsEditor initial={view()} kind="company" />);
    fireEvent.change(screen.getByLabelText("Mine"), { target: { value: "Short answers." } });
    fireEvent.click(screen.getAllByRole("button", { name: "Save" })[1]!);
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith({ scope: "person", text: "Short answers." });
    });
  });

  it("without companies there is only mine, and no company is named", () => {
    renderIntl(<InstructionsEditor initial={view({ space: null })} kind="company" single />);
    expect(screen.queryByLabelText("Of the company")).toBeNull();
    expect(screen.getByText("Only you get them: how you like the answers.")).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent(/compan/i);
  });
});
