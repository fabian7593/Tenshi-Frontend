// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { ChatHeader } from "./chat-header";

describe("ChatHeader", () => {
  const header = (title: string) =>
    renderIntl(
      <ChatHeader
        title={title}
        tiers={["fast", "best"]}
        tier="fast"
        onTier={vi.fn()}
        busy={false}
        readOnly={false}
        onList={vi.fn()}
        meter={null}
      />,
    );

  it("keeps room for the title at every width, so that «New conversation» is not cut on a tablet", () => {
    header("New conversation");
    const title = screen.getByTestId("chat-title");
    // The room is kept also from 768 px up (a tablet), not only on a phone
    expect(title.className.split(" ")).toContain("basis-48");
    expect(title.className).not.toContain("max-md:basis");
  });

  it("shows a long title whole on hover", () => {
    header("Prices of the cakes for the Christmas orders of the shop");
    expect(screen.getByTestId("chat-title")).toHaveAttribute(
      "title",
      "Prices of the cakes for the Christmas orders of the shop",
    );
  });
});
