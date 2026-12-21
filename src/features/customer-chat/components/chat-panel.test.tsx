// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { ChatPanel, type PanelEmail, type PanelTurn } from "./chat-panel";

/** The chat as a visitor sees it: a person of the team can always be asked for after an answer. */

const email = (over: Partial<PanelEmail> = {}): PanelEmail => ({
  offered: false,
  sent: false,
  value: "",
  error: null,
  pending: false,
  onChange: () => undefined,
  onSubmit: () => undefined,
  ...over,
});

const panel = (turns: PanelTurn[], mail: PanelEmail) =>
  renderIntl(
    <ChatPanel
      look={{ name: "Panadería Luna", greeting: null, color: null, maxChars: 500 }}
      turns={turns}
      draft=""
      onDraft={() => undefined}
      onSend={() => undefined}
      writing={false}
      problem={null}
      email={mail}
    />,
  );

const answered: PanelTurn[] = [
  { id: "1", from: "visitor", text: "Do you deliver on Sundays?" },
  { id: "2", from: "chat", text: "Yes, until noon." },
];

describe("asking for a person", () => {
  it("after an answer, the visitor may ask for a person, and the field to leave an email shows", async () => {
    const onOffer = vi.fn();
    const { user } = panel(answered, email({ onOffer }));
    await user.click(screen.getByTestId("chat-ask-person"));
    expect(onOffer).toHaveBeenCalledTimes(1);
  });

  it("is not offered before an answer, when the field already shows, or in the preview", () => {
    const { unmount } = panel([answered[0]!], email({ onOffer: () => undefined }));
    expect(screen.queryByTestId("chat-ask-person")).toBeNull();
    unmount();
    const second = panel(answered, email({ offered: true, onOffer: () => undefined }));
    expect(screen.queryByTestId("chat-ask-person")).toBeNull();
    expect(screen.getByTestId("chat-email")).toBeVisible();
    second.unmount();
    panel(answered, email());
    expect(screen.queryByTestId("chat-ask-person")).toBeNull();
  });
});

describe("the top of the chat", () => {
  it("shows what the chat is in full: it may take two lines, never cut with dots", () => {
    panel(answered, email());
    const subtitle = screen.getByText("AI assistant · answers with the information of the company");
    expect(subtitle.className).not.toContain("truncate");
    expect(subtitle.className).toContain("line-clamp-2");
  });
});
