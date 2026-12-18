// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PromptDetail } from "../rules";

const { save, refresh } = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn() }));
vi.mock("../actions/prompts", () => ({ saveVersionAction: save }));
vi.mock("next/navigation", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  useRouter: () => ({ refresh }),
}));

import { VersionEditor, type Writing } from "./version-editor";

const PROMPT: PromptDetail = {
  key: "support.reply",
  description: null,
  active: 4,
  previous: null,
  test: null,
  changedAt: "2026-12-10T10:00:00.000Z",
  versions: [5, 4].map((number) => ({
    version: number,
    state: number === 5 ? "draft" : "published",
    fromApp: false,
    text: `Text ${String(number)} {{question}}`,
    blanks: ["question"],
    model: null,
    temperature: null,
    shape: null,
    notes: "before",
    at: "2026-12-10T10:00:00.000Z",
    writtenBy: null,
    publishedBy: null,
  })),
};
const onSaved = vi.fn();
const onClose = vi.fn();
const draw = (writing: Writing, person = "7") =>
  renderIntl(
    <VersionEditor
      prompt={PROMPT}
      writing={writing}
      person={person}
      onClose={onClose}
      onSaved={onSaved}
    />,
  );
const text = () => screen.getByRole("textbox", { name: /What the AI is told/ });
const write = (value: string) => fireEvent.change(text(), { target: { value } });

beforeEach(() => {
  vi.resetAllMocks();
  window.sessionStorage.clear();
});

describe("writing a version", () => {
  it("starts from the version that answers and saves a draft", async () => {
    save.mockResolvedValue({ ok: true, value: 6 });
    const { user } = draw({ draft: null, base: 4 });
    expect(text()).toHaveValue("Text 4 {{question}}");
    expect(screen.getByTestId("prompt-editor")).toHaveTextContent("The app fills in: {{question}}");
    write("Shorter {{question}}");
    await user.click(screen.getByTestId("prompt-save-draft"));
    expect(save).toHaveBeenCalledWith({
      key: "support.reply",
      draft: null,
      base: 4,
      text: "Shorter {{question}}",
      temperature: null,
      notes: "",
    });
    await waitFor(() => {
      expect(onSaved).toHaveBeenCalledWith(6);
    });
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("keeps what was written when saving fails, also after a reload, only for the same person", async () => {
    save.mockRejectedValue(new Error("offline"));
    const { user, unmount } = draw({ draft: null, base: 4 });
    write("Half an idea");
    await user.click(screen.getByTestId("prompt-save-draft"));
    expect(await screen.findByRole("alert")).toBeInTheDocument();
    expect(text()).toHaveValue("Half an idea");
    unmount();

    const other = draw({ draft: null, base: 4 }, "8");
    expect(text()).toHaveValue("Text 4 {{question}}");
    other.unmount();

    const again = draw({ draft: null, base: 4 });
    expect(text()).toHaveValue("Half an idea");
    await again.user.click(screen.getByRole("button", { name: "Throw it away and start again" }));
    expect(text()).toHaveValue("Text 4 {{question}}");
    expect(window.sessionStorage).toHaveLength(0);
  });

  it("offers a new version when somebody published the draft meanwhile", async () => {
    save.mockResolvedValueOnce({ view: { kind: "refused", reason: "prompt_conflict" } });
    save.mockResolvedValueOnce({ ok: true, value: 6 });
    const { user } = draw({ draft: 5, base: 5 });
    write("Better");
    await user.click(screen.getByTestId("prompt-save-draft"));
    await user.click(await screen.findByTestId("prompt-save-new"));
    expect(save).toHaveBeenLastCalledWith(
      expect.objectContaining({ draft: null, base: 5, text: "Better" }),
    );
  });

  it("warns of a new blank and does not save one written in two ways or nothing", async () => {
    const { user } = draw({ draft: null, base: 4 });
    write("{{question}} in {{tone}}");
    expect(screen.getByTestId("prompt-editor")).toHaveTextContent(
      "This version asks the app for {{tone}}",
    );
    write("{{question}} {{{question}}}");
    expect(text()).toHaveAttribute("aria-invalid", "true");
    await user.click(screen.getByTestId("prompt-save-draft"));
    write(" ");
    await user.click(screen.getByTestId("prompt-save-draft"));
    expect(screen.getByText("Write what the AI has to do.")).toBeInTheDocument();
    expect(save).not.toHaveBeenCalled();
  });
});
