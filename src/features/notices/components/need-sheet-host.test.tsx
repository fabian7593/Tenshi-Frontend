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
const host = (canBuy = true, canCaps = false) => (
  <NeedSheetHost
    canBuyCredits={canBuy}
    canChangePlan
    canChangeCaps={canCaps}
    seatOffer={<p>One more seat</p>}
  />
);
const draw = (
  options: { canBuy?: boolean; canCaps?: boolean } = {},
  locale: "en" | "es" | "ja" = "en",
) => renderIntl(host(options.canBuy, options.canCaps), { locale });

beforeEach(() => {
  path.now = "/documents";
});
afterEach(() => {
  document.cookie = `${NEED_COOKIE}=; path=/; max-age=0`;
});

describe("the sheet of a 402 for a limit of the plan", () => {
  it("says which limit and how much is used, and offers to change the plan", async () => {
    leave({ kind: "upgrade", metric: "client_workspaces", limit: 3, used: 3 });
    draw({}, "es");
    const dialog = await screen.findByRole("dialog", { name: "Tu plan no incluye esto" });
    expect(dialog).toHaveTextContent(
      "Tu plan permite 3 espacios de cliente y ya usas 3. Cambia de plan para continuar.",
    );
    expect(screen.getByRole("link", { name: "Cambiar de plan" })).toHaveAttribute(
      "href",
      "/billing/plans",
    );
  });

  it("without the limit it says the text of always", async () => {
    leave({ kind: "upgrade", metric: "client_workspaces" });
    draw();
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "You reached a limit of your plan, or this feature is not in it. Change plan to continue.",
    );
  });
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

  it("a client whose agency pays is told to ask the agency, with nothing to buy", async () => {
    leave({ kind: "credits", cost: 5, available: null, agency: "Agencia ~ Horizonte" });
    draw({}, "es");
    const dialog = await screen.findByRole("dialog", { name: "No quedan créditos" });
    expect(dialog).toHaveTextContent("Esta acción cuesta 5 créditos y no tienes suficientes.");
    expect(dialog).toHaveTextContent("los paga Agencia - Horizonte. Pídele que agregue más.");
    expect(screen.queryByTestId("need-action")).toBeNull();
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

describe("the sheet of a cap of the AI that is used up (phase 3)", () => {
  it("says it was the cap of the company, how much was used and when it starts again; who sets the caps may change them", async () => {
    path.now = "/ai/chat";
    leave({
      kind: "cap",
      cap: "wallet",
      limit: 2000,
      used: 2000,
      resetsAt: "2027-01-01T12:00:00.000Z",
    });
    draw({ canCaps: true });
    const dialog = await screen.findByRole("dialog", { name: "You reached this month's AI cap" });
    expect(dialog).toHaveTextContent("Your company used 2,000 of 2,000 AI credits this month.");
    expect(dialog).toHaveTextContent("The cap starts again on January 1, 2027.");
    expect(screen.getByTestId("need-cap-bar")).toBeInTheDocument();
    // Buying credits does not raise a cap: the action is the caps
    expect(screen.getByRole("link", { name: "Change the caps" })).toHaveAttribute(
      "href",
      "/org/ai",
    );
  });

  it("a person who reached their own cap is told whom to ask, in their language", async () => {
    leave({ kind: "cap", cap: "person", limit: 30, used: 30, resetsAt: null });
    draw({ canCaps: false }, "es");
    const dialog = await screen.findByRole("dialog", {
      name: "Llegaste al tope de IA de este mes",
    });
    expect(dialog).toHaveTextContent("Usaste 30 de 30 créditos de IA este mes. Pídele al dueño");
    expect(screen.queryByTestId("need-action")).toBeNull();
  });

  it("nobody raises their own cap: who manages the billing is told whom to ask too", async () => {
    leave({ kind: "cap", cap: "person", limit: 30, used: 30, resetsAt: null });
    draw({ canCaps: true });
    const dialog = await screen.findByRole("dialog", { name: "You reached this month's AI cap" });
    expect(dialog).toHaveTextContent("Ask the owner or an admin of the company to raise it.");
    expect(screen.queryByRole("link", { name: "Change the caps" })).toBeNull();
  });

  it("a cap of 0 says there is no AI, without a bar", async () => {
    leave({ kind: "cap", cap: "person", limit: 0, used: 0, resetsAt: null });
    draw({ canCaps: false });
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "You have no AI credits this month.",
    );
    expect(screen.queryByTestId("need-cap-bar")).toBeNull();
  });
});
