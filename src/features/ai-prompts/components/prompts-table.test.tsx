// @vitest-environment jsdom
import { screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { PromptLine } from "../rules";

const { create, push } = vi.hoisted(() => ({ create: vi.fn(), push: vi.fn() }));
vi.mock("../actions/prompts", () => ({
  createPromptAction: create,
  describePromptAction: vi.fn(),
}));
vi.mock("next/navigation", async (original) => ({
  ...(await original<Record<string, unknown>>()),
  usePathname: () => "/platform/ai/prompts",
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push, replace: vi.fn(), refresh: vi.fn(), prefetch: vi.fn() }),
}));

import { PromptsTable } from "./prompts-table";

const row = (over: Partial<PromptLine>): PromptLine => ({
  key: "ai.chat",
  name: "Chat, basic",
  about: "How the assistant answers.",
  description: null,
  active: 4,
  previous: null,
  test: null,
  changedAt: "2026-12-16T08:00:00.000Z",
  ...over,
});
const draw = (mayCreate = true) =>
  renderIntl(
    <PromptsTable
      rows={[
        row({ test: { version: 5, percent: 20 } }),
        row({ key: "rag.answer", name: "Answer", changedAt: "2026-12-15T23:00:00.000Z" }),
        row({
          key: "support.reply",
          name: "Support reply",
          active: null,
          changedAt: "2026-10-01T10:00:00.000Z",
        }),
      ]}
      total={3}
      state={{ page: 1, size: 20, q: "", sort: "changed", order: "desc", filters: {}, hidden: [] }}
      error={false}
      mayCreate={mayCreate}
      now="2026-12-16T12:00:00.000Z"
    />,
  );

beforeEach(() => {
  vi.resetAllMocks();
});

describe("the list of prompts (P18)", () => {
  it("shows the name first, the version that answers, the test and when it changed", () => {
    draw();
    const rows = within(screen.getByRole("table")).getAllByRole("row").slice(1);
    expect(rows[0]).toHaveTextContent(/Chat, basic.*v4.*v5 at 20%.*Today/);
    // The identifier is for who writes code: the list is read by name
    expect(rows[0]).not.toHaveTextContent("ai.chat");
    expect(rows[1]).toHaveTextContent(/No test.*Yesterday/);
    expect(rows[2]).toHaveTextContent(/None yet.*Oct 1, 2026/);
    expect(within(rows[0] as HTMLElement).getByRole("link")).toHaveAttribute(
      "href",
      "/platform/ai/prompts/ai.chat",
    );
  });

  it("creates one by its name: nobody writes an identifier, and the name says it when it is taken", async () => {
    const { user } = draw();
    await user.click(screen.getByTestId("prompt-new"));
    const name = screen.getByRole("textbox", { name: "Name" });
    expect(name).toHaveFocus();
    await user.click(screen.getByTestId("prompt-save"));
    expect(name).toHaveAccessibleDescription(/Write a name/);
    expect(create).not.toHaveBeenCalled();

    await user.type(name, "Support reply");
    await user.type(screen.getByRole("textbox", { name: /What it is for/ }), "Answers support");
    create.mockResolvedValueOnce({ view: { kind: "refused", reason: "prompt_conflict" } });
    await user.click(screen.getByTestId("prompt-save"));
    expect(await screen.findByText(/There is already a prompt/)).toBeInTheDocument();
    expect(name).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByRole("textbox", { name: /What it is for/ })).toHaveValue("Answers support");

    await user.type(name, "s");
    create.mockResolvedValueOnce({ ok: true, value: null });
    await user.click(screen.getByTestId("prompt-save"));
    expect(create).toHaveBeenLastCalledWith({ key: "support_replys", about: "Answers support" });
    expect(push).toHaveBeenCalledWith("/platform/ai/prompts/support_replys");
  });

  it("lets the developer write another identifier, folded, and says there what is wrong with it", async () => {
    const { user } = draw();
    await user.click(screen.getByTestId("prompt-new"));
    await user.type(screen.getByRole("textbox", { name: "Name" }), "Support reply");
    expect(screen.queryByRole("textbox", { name: "Identifier" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "For the developer" }));
    const key = screen.getByRole("textbox", { name: "Identifier" });
    expect(key).toHaveValue("support_reply");
    await user.clear(key);
    await user.type(key, "Support reply");
    await user.click(screen.getByTestId("prompt-save"));
    expect(screen.getByRole("textbox", { name: "Identifier" })).toHaveAccessibleDescription(
      /Use only lowercase letters/,
    );
    expect(create).not.toHaveBeenCalled();

    const again = screen.getByRole("textbox", { name: "Identifier" });
    await user.clear(again);
    await user.type(again, "Support.reply");
    create.mockResolvedValueOnce({ ok: true, value: null });
    await user.click(screen.getByTestId("prompt-save"));
    expect(create).toHaveBeenLastCalledWith({ key: "support.reply", about: "" });
  });

  it("has no button for who may not create", () => {
    draw(false);
    expect(screen.queryByTestId("prompt-new")).not.toBeInTheDocument();
  });
});
