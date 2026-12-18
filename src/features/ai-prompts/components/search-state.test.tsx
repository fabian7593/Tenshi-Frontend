// @vitest-environment jsdom
import { act, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { LANGUAGES } from "@/lib/i18n/languages";
import { renderIntl } from "../../../../test/render";
import type { SearchView } from "../search-rules";

const { actions } = vi.hoisted(() => ({ actions: { read: vi.fn(), rebuild: vi.fn() } }));
vi.mock("../actions/search", () => ({
  readSearchAction: actions.read,
  rebuildSearchAction: actions.rebuild,
}));

import { SearchState } from "./search-state";

const view = (over: Partial<SearchView> = {}): SearchView => ({
  engine: "local",
  model: "local:Qdrant/paraphrase-multilingual-MiniLM-L12-v2-onnx-Q",
  state: "ready",
  total: 12_340,
  done: 12_340,
  vectors: 12_340,
  startedAt: "2026-12-16T10:00:00.000Z",
  finishedAt: "2026-12-16T10:12:00.000Z",
  readAt: "2026-12-16T11:00:00.000Z",
  ...over,
});
const running = view({
  state: "rebuilding",
  done: 4_200,
  vectors: 4_200,
  finishedAt: null,
  readAt: "2026-12-16T10:10:00.000Z",
});
const draw = (initial: SearchView, mayRebuild = true) =>
  renderIntl(<SearchState initial={initial} mayRebuild={mayRebuild} />);

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

describe("the state of the search by meaning (P20)", () => {
  it("says the model, that it is free, and how many pieces are ready", () => {
    draw(view());
    expect(screen.getByTestId("search-model")).toHaveTextContent("MiniLM");
    expect(screen.getByTestId("search-model")).toHaveTextContent("On your server, free");
    expect(screen.getByTestId("search-ready")).toHaveTextContent("12,340");
    expect(screen.getByTestId("search-pending")).toHaveTextContent("Everything is ready");
  });

  it("asks before rebuilding: what it does, how long and that the search goes on", async () => {
    actions.rebuild.mockResolvedValue({ ok: true, search: running });
    const { user } = draw(view());
    await user.click(screen.getByTestId("search-rebuild"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("It deletes no file.");
    expect(dialog).toHaveTextContent("The search keeps working meanwhile");
    expect(dialog).toHaveTextContent("The last time it took 12 minutes.");
    expect(dialog).not.toHaveTextContent("it charges");
    expect(actions.rebuild).not.toHaveBeenCalled();
    await user.click(within(dialog).getByRole("button", { name: "Rebuild the index" }));
    expect(await screen.findByTestId("search-progress")).toHaveTextContent(
      "4,200 of 12,340 pieces. About 20 minutes left.",
    );
    expect(screen.getByTestId("search-progress")).toHaveTextContent("even if you close the page");
    expect(screen.queryByTestId("search-rebuild")).not.toBeInTheDocument();
  });

  it("warns of the cost when the texts go out, and keeps the window when it fails", async () => {
    actions.rebuild.mockRejectedValue(new Error("offline"));
    const { user } = draw(
      view({ engine: "provider", model: "ai:openai/text-embedding-3-small", finishedAt: null }),
    );
    expect(screen.getByTestId("search-model")).toHaveTextContent("text-embedding-3-small");
    await user.click(screen.getByTestId("search-rebuild"));
    const dialog = screen.getByRole("dialog");
    expect(dialog).toHaveTextContent("it charges for what is missing");
    await user.click(within(dialog).getByRole("button", { name: "Rebuild the index" }));
    expect(await within(dialog).findByRole("alert")).toBeInTheDocument();
  });

  it("reads how far it is by itself until it ends", async () => {
    vi.useFakeTimers();
    actions.read.mockRejectedValueOnce(new Error("offline"));
    actions.read.mockResolvedValue({ ok: true, search: view() });
    draw(running);
    expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "34");
    await act(() => vi.advanceTimersByTimeAsync(8_500));
    expect(screen.queryByTestId("search-progress")).not.toBeInTheDocument();
    expect(actions.read).toHaveBeenCalledTimes(2);
    await act(() => vi.advanceTimersByTimeAsync(20_000));
    expect(actions.read).toHaveBeenCalledTimes(2);
  });

  it("says in plain words that it stopped, and shows no button to who may only read", () => {
    draw(view({ state: "failed", done: 4_200, vectors: 4_200 }), false);
    expect(screen.getByRole("alert")).toHaveTextContent("at 4,200 of 12,340 pieces");
    expect(screen.getByTestId("search-pending")).toHaveTextContent("8,140");
    expect(screen.queryByTestId("search-rebuild")).not.toBeInTheDocument();
  });

  it.each(LANGUAGES)("has every text in %s", async (locale) => {
    for (const state of ["rebuilding", "failed", "never", "ready"] as const) {
      const { user, unmount } = renderIntl(
        <SearchState initial={{ ...running, engine: "provider", state }} mayRebuild />,
        { locale },
      );
      if (state !== "rebuilding") await user.click(screen.getByTestId("search-rebuild"));
      expect(document.body.textContent).not.toMatch(/aiPrompts|[{}]/);
      unmount();
    }
  });

  it("does not say that everything is ready before the first time", () => {
    draw(view({ state: "never", total: 0, done: 0, vectors: 3, finishedAt: null }));
    expect(screen.getByTestId("search-ready")).toHaveTextContent("3");
    expect(screen.getByTestId("search-pending")).toHaveTextContent("known after the first time");
    expect(screen.getByTestId("search-rebuild")).toBeInTheDocument();
  });
});
