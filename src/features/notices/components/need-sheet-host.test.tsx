// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { encodeNeed, NEED_COOKIE, type Need } from "@/lib/need";

const { path } = vi.hoisted(() => ({ path: { now: "/documents" } }));
vi.mock("next/navigation", () => ({ usePathname: () => path.now }));

import { NeedSheetHost } from "./need-sheet-host";

const leave = (need: Need) => {
  document.cookie = `${NEED_COOKIE}=${encodeURIComponent(encodeNeed(need))}; path=/`;
};
const host = (canBuy = true) => (
  <NeedSheetHost canBuyCredits={canBuy} canChangePlan seatOffer={<p>One more seat</p>} />
);
const draw = (options: { canBuy?: boolean } = {}, locale: "en" | "es" | "ja" = "en") =>
  renderIntl(host(options.canBuy), { locale });

beforeEach(() => {
  path.now = "/documents";
});
afterEach(() => {
  document.cookie = `${NEED_COOKIE}=; path=/; max-age=0`;
});

describe("the sheet of a 402 for credits", () => {
  it("says what the action costs, what the person has, and offers to buy credits", async () => {
    leave({ kind: "credits", cost: 5, available: 2 });
    draw();
    expect(await screen.findByTestId("need-sheet-credits")).toBeInTheDocument();
    expect(screen.getByRole("dialog", { name: "You need more credits" })).toHaveTextContent(
      "This action costs 5 credits and you have 2.",
    );
    expect(screen.getByRole("link", { name: "Buy credits" })).toHaveAttribute("href", "/credits");
    // The note is read once
    expect(document.cookie).not.toContain(NEED_COOKIE);
  });

  it("says it in the language of the person", async () => {
    leave({ kind: "credits", cost: 5, available: 2 });
    const { unmount } = draw({}, "es");
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Esta acción cuesta 5 créditos y tienes 2.",
    );
    unmount();
    leave({ kind: "credits", cost: 5, available: 2 });
    draw({ canBuy: false }, "ja");
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "この操作には5クレジットが必要ですが、残高は2です。会社のオーナー",
    );
  });

  it("who cannot buy is told whom to ask, and an unknown balance never hides the price", async () => {
    leave({ kind: "credits", cost: 1, available: null });
    draw({ canBuy: false });
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "This action costs 1 credit and you do not have enough. Ask the owner or an admin",
    );
    expect(screen.queryByTestId("need-action")).toBeNull();
  });

  it("without the price of an action the text is the one of always", async () => {
    leave({ kind: "credits", cost: null, available: 0 });
    draw();
    expect(await screen.findByRole("dialog")).toHaveTextContent("You have no credits left");
  });

  it("does not open over the wallet, which already explains it", async () => {
    path.now = "/credits";
    leave({ kind: "credits", cost: 5, available: 2 });
    draw();
    // The note is used up all the same
    await waitFor(() => {
      expect(document.cookie).not.toContain(NEED_COOKIE);
    });
    expect(screen.queryByRole("dialog")).toBeNull();
  });
});

describe("the sheet of a 402 for a seat", () => {
  it("holds the offer of one more seat and closes when the person goes to pay it", async () => {
    path.now = "/org/members";
    leave({ kind: "seats" });
    const { rerender } = draw();
    expect(await screen.findByRole("dialog", { name: "There is no free seat" })).toHaveTextContent(
      "One more seat",
    );
    expect(screen.queryByTestId("need-action")).toBeNull();
    path.now = "/billing/checkout";
    rerender(host());
    await waitFor(() => {
      expect(screen.queryByRole("dialog")).toBeNull();
    });
  });
});
