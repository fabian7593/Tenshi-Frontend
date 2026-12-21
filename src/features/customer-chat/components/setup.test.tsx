// @vitest-environment jsdom
import { screen, waitFor, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { ChatSettings, ChatView } from "../rules";

/** The set up of the chat for the customers: what is missing for it to show on the website, and what is not saved. */

const { save, read } = vi.hoisted(() => ({ save: vi.fn(), read: vi.fn() }));
vi.mock("../actions/company", () => ({
  saveChatAction: save,
  chatAction: read,
  rotateKeyAction: vi.fn(),
  conversationsAction: vi.fn(),
  conversationAction: vi.fn(),
  deleteConversationAction: vi.fn(),
}));

import { ChatScreen } from "./chat-screen";

const KEY = "cc_Q2hhdEZvckN1c3RvbWVyc0V4YW1wbGUx";
const settings = (over: Partial<ChatSettings> = {}): ChatSettings => ({
  enabled: true,
  greeting: null,
  color: null,
  sources: "all",
  sourceIds: [],
  origins: ["https://www.example.com"],
  hostedPage: true,
  publicKey: KEY,
  monthlyLimit: null,
  ...over,
});
const view = (over: Partial<ChatView> = {}): ChatView => ({
  state: "on",
  settings: settings(),
  usage: { used: 0, limit: 500, planLimit: 500, resetsAt: "2027-01-01T00:00:00.000Z" },
  files: [{ id: 1, name: "menu.pdf", ready: true }],
  seen: [],
  limits: { maxMessageChars: 500, maxOrigins: 10, keepDays: 90 },
  ...over,
});
const seen = (website: string, allowed: boolean) => ({
  website,
  allowed,
  lastAt: new Date().toISOString(),
});
const draw = (initial: ChatView) =>
  renderIntl(
    <ChatScreen
      initial={initial}
      conversations={null}
      name="Acme"
      webOrigin="https://app.example.com"
    />,
  );
const steps = () =>
  within(screen.getByTestId("chat-steps"))
    .getAllByRole("listitem")
    .map((item) => item.getAttribute("data-done") === "true");

afterEach(() => {
  vi.clearAllMocks();
});

describe("putting the chat on the website", () => {
  it("before the first save it says the steps, and that the line comes with the save", () => {
    draw(
      view({ state: "off", settings: settings({ enabled: false, origins: [], publicKey: null }) }),
    );
    expect(steps()).toEqual([false, false, false]);
    expect(screen.getByTestId("chat-install")).toHaveTextContent(
      "The line appears here when you save for the first time.",
    );
    expect(screen.queryByRole("textbox", { name: "Line for your website" })).toBeNull();
  });

  it("“Check now” says when the line is on the website, without touching what is being written", async () => {
    read.mockResolvedValue({
      ok: true,
      value: view({ seen: [seen("https://www.example.com", true)] }),
    });
    const { user } = draw(view());
    expect(steps()).toEqual([true, true, false]);
    await user.type(screen.getByRole("textbox", { name: "First message" }), "Hi!");
    await user.click(screen.getByRole("button", { name: "Check now" }));
    await waitFor(() => {
      expect(screen.getByTestId("chat-install")).toHaveTextContent(
        "It works on https://www.example.com.",
      );
    });
    expect(steps()).toEqual([true, true, true]);
    expect(screen.getByRole("textbox", { name: "First message" })).toHaveValue("Hi!");
    expect(screen.getByTestId("chat-unsaved")).toBeVisible();
  });

  it("the line on another website: it says which one, and adds it with what was saved, not with the draft", async () => {
    const other = "https://example.com";
    save.mockImplementation((body: { origins: string[] }) =>
      Promise.resolve({
        ok: true,
        value: view({ settings: settings({ origins: body.origins }), seen: [seen(other, true)] }),
      }),
    );
    const { user } = draw(view({ seen: [seen(other, false)] }));
    await user.type(screen.getByRole("textbox", { name: "First message" }), "Draft");
    await user.click(screen.getByRole("button", { name: `Add ${other}` }));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(
        expect.objectContaining({ greeting: null, origins: ["https://www.example.com", other] }),
      );
    });
    expect(await screen.findByText(/^Added\./)).toBeVisible();
    // The form keeps the draft, and has the website too
    expect(screen.getByRole("textbox", { name: "First message" })).toHaveValue("Draft");
    expect(screen.getByRole("button", { name: `Remove ${other}` })).toBeVisible();
  });

  it("a website without https cannot open it: it says so instead of offering to add it", () => {
    draw(view({ seen: [seen("http://shop.example.com", false)] }));
    expect(screen.getByRole("alert")).toHaveTextContent("https://");
    expect(screen.queryByRole("button", { name: /^Add http/ })).toBeNull();
  });
});

describe("the color of the chat", () => {
  it("is chosen with one click, with no code to write", async () => {
    save.mockResolvedValue({ ok: true, value: view({ settings: settings({ color: "#1d4ed8" }) }) });
    const { user } = draw(view());
    await user.click(screen.getByRole("button", { name: "Blue" }));
    expect(screen.getByRole("button", { name: "Blue" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByTestId("chat-save"));
    await waitFor(() => {
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ color: "#1d4ed8" }));
    });
    expect(await screen.findByText("Saved. Your visitors see the changes now.")).toBeVisible();
  });
});
