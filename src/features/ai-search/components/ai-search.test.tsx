// @vitest-environment jsdom
import { act, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { Found, SearchSetup } from "../rules";

const mocks = vi.hoisted(() => ({
  push: vi.fn(),
  setup: vi.fn(),
  offer: vi.fn(),
  fetch: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock("../actions/setup", () => ({ searchSetupAction: mocks.setup }));
vi.mock("@/features/ai", () => ({
  offerQuestion: mocks.offer,
  FileReader: ({ file }: { file: { name: string } }) => <p>Reading {file.name}</p>,
}));

import { CommandCenter, usePalette } from "@/components/shell/command-center";
import type { ShellGroup } from "@/components/shell/types";
import { AiSearch } from "./ai-search";

const groups: ShellGroup[] = [
  {
    area: "app",
    entries: [
      { id: "a", href: "/ai/chat", labelKey: "ai.nav.chat", icon: "chat" },
      { id: "b", href: "/ai/sources", labelKey: "ai.nav.sources", icon: "book" },
    ],
  } as unknown as ShellGroup,
];

const setup = (over: Partial<SearchSetup> = {}): SearchSetup => ({
  ask: true,
  search: "on",
  byMeaning: true,
  sources: true,
  cost: 2,
  ...over,
});
const FOUND: Found = {
  sources: [{ id: 7, name: "Prices 2027.pdf", text: "Shipping in San José costs ₡2,500." }],
  conversations: [{ id: "c-1", title: "Delivery", text: "We charge by distance.", sharedBy: null }],
};
const answer = (found: Found, status = 200) =>
  Promise.resolve(status === 200 ? Response.json(found) : new Response(null, { status }));

function Opener() {
  const palette = usePalette();
  return <button onClick={palette.open}>Search</button>;
}
const shell = (scope = "ana/acme") => (
  <AiSearch scope={scope}>
    <CommandCenter groups={groups} signOut={() => Promise.resolve()}>
      <Opener />
    </CommandCenter>
  </AiSearch>
);
const open = async () => {
  const view = renderIntl(shell());
  await view.user.click(screen.getByRole("button", { name: "Search" }));
  // What the palette may offer is here before somebody writes
  await act(() => Promise.resolve());
  return view;
};
const rows = () => screen.queryAllByRole("option").map((row) => row.textContent);
const write = (view: Awaited<ReturnType<typeof open>>, text: string) =>
  view.user.type(screen.getByRole("combobox"), text);

beforeEach(() => {
  vi.resetAllMocks();
  mocks.setup.mockResolvedValue(setup());
  mocks.fetch.mockImplementation(() => answer(FOUND));
  vi.stubGlobal("fetch", mocks.fetch);
});

describe("the AI in Ctrl+K", () => {
  it("offers to ask first, then the screens, and adds under them what it finds by meaning", async () => {
    const view = await open();
    await write(view, "sources");
    expect(rows()).toEqual(["Ask the AI: “sources”With your sources, about 2 credits", "Sources"]);
    // The Enter of always: the screen, not the AI
    expect(screen.getByRole("option", { selected: true })).toHaveTextContent("Sources");
    expect(screen.getByRole("status")).toHaveTextContent("Looking in your sources");
    expect(await screen.findByText("By meaning, in your sources")).toBeInTheDocument();
    expect(rows()).toEqual([
      "Ask the AI: “sources”With your sources, about 2 credits",
      "Sources",
      "Prices 2027.pdfShipping in San José costs ₡2,500.",
      "DeliveryWe charge by distance.",
    ]);
    expect(screen.getByRole("status")).toHaveTextContent(
      "2 results in your sources and conversations",
    );
  });

  it("asks the server once when the person stops writing, not at each letter", async () => {
    const view = await open();
    await write(view, "shipping");
    await screen.findByText("Delivery");
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
    const [url, init] = mocks.fetch.mock.calls[0] as [string, RequestInit];
    // What is written is not in the address
    expect(url).toBe("/ai/search");
    expect(JSON.parse(String(init.body))).toEqual({ question: "shipping" });
  });

  it("stops the old search when somebody goes on writing, and never shows it", async () => {
    const signals: AbortSignal[] = [];
    mocks.fetch.mockImplementation((_url: string, init: RequestInit) => {
      if (init.signal) signals.push(init.signal);
      return signals.length === 1 ? new Promise(() => undefined) : answer(FOUND);
    });
    const view = await open();
    await write(view, "ship");
    await waitFor(() => {
      expect(signals).toHaveLength(1);
    });
    await write(view, "ping");
    expect(signals[0]?.aborted).toBe(true);
    await screen.findByText("Delivery");
    expect(signals).toHaveLength(2);
  });

  it("leaves the question in the chat, opens a conversation, and reads a file", async () => {
    const view = await open();
    await write(view, "How much is shipping?");
    await view.user.click(screen.getByRole("option", { name: /Ask the AI/ }));
    expect(mocks.offer).toHaveBeenCalledWith("How much is shipping?");
    expect(mocks.push).toHaveBeenCalledWith("/ai/chat");
    expect(screen.queryByRole("dialog")).toBeNull();

    await view.user.click(screen.getByRole("button", { name: "Search" }));
    await write(view, "shipping");
    await view.user.click(await screen.findByRole("option", { name: /Delivery/ }));
    expect(mocks.push).toHaveBeenLastCalledWith("/ai/chat/c-1");

    await view.user.click(screen.getByRole("button", { name: "Search" }));
    await write(view, "shipping");
    await view.user.click(await screen.findByRole("option", { name: /Prices 2027/ }));
    expect(screen.getByText("Reading Prices 2027.pdf")).toBeInTheDocument();
  });

  it("works as always without the AI, without a connection and while nothing is written", async () => {
    mocks.setup.mockRejectedValue(new Error("offline"));
    const view = await open();
    expect(rows()).toEqual(["Chat", "Sources", "Sign out"]);
    await write(view, "sourc");
    expect(rows()).toEqual(["Sources"]);
    await view.user.keyboard("{Enter}");
    expect(mocks.push).toHaveBeenCalledWith("/ai/sources");
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("keeps the screens when the search fails, and says it only when it is for going too fast", async () => {
    mocks.fetch.mockImplementation(() => answer(FOUND, 503));
    const view = await open();
    await write(view, "chat");
    await waitFor(() => {
      expect(screen.getByRole("status").textContent).toBe("");
    });
    expect(rows()).toHaveLength(2);
    mocks.fetch.mockImplementation(() => answer(FOUND, 429));
    await view.user.clear(screen.getByRole("combobox"));
    await write(view, "sources");
    expect(await screen.findByText(/a lot of searches in a minute/)).toBeInTheDocument();
  });

  it("says in one line that another plan searches, only when no screen matches", async () => {
    mocks.setup.mockResolvedValue(setup({ ask: false, search: "not_in_plan" }));
    const view = await open();
    await write(view, "chat");
    expect(screen.queryByText(/higher plan/)).toBeNull();
    await write(view, "zzz");
    expect(screen.getByText(/comes with a higher plan/)).toBeInTheDocument();
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it("puts the question under the screens when it arrives late, so nothing is pushed down", async () => {
    let arrive: (value: SearchSetup) => void = () => undefined;
    mocks.setup.mockReturnValue(new Promise<SearchSetup>((resolve) => (arrive = resolve)));
    const view = await open();
    await write(view, "chat");
    expect(rows()).toEqual(["Chat"]);
    await act(async () => {
      arrive(setup({ search: "off", cost: "free" }));
      await Promise.resolve();
    });
    expect(rows()).toEqual(["Chat", "Ask the AI: “chat”With your sources"]);
  });

  it("asks again what there is when the person goes to another company", async () => {
    const view = await open();
    await write(view, "chat");
    expect(rows()).toHaveLength(2);
    mocks.setup.mockResolvedValue(null);
    view.rerender(shell("ana/other"));
    await act(() => Promise.resolve());
    expect(rows()).toEqual(["Chat"]);
    expect(mocks.setup).toHaveBeenCalledTimes(2);
  });
});
