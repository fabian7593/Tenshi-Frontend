// @vitest-environment jsdom
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { CREDIT_PERMISSIONS as P } from "../state";
import type { ActionPriceAdminView, LedgerRow } from "../rules";

const { save, refresh } = vi.hoisted(() => ({ save: vi.fn(), refresh: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("../actions/platform", () => ({ saveActionPriceAction: save }));

import { ActionPrices } from "./action-prices";
import { HistoryList } from "./history-list";
import { PricesAdmin } from "./prices-admin";

const price = (patch: Partial<ActionPriceAdminView> = {}): ActionPriceAdminView => ({
  id: 1,
  code: "product_description",
  name: "Write a product description",
  description: "The AI writes the text of a product for your store",
  credits: 5,
  isActive: true,
  declared: true,
  translations: {},
  ...patch,
});
const ALL = [P.priceRead, P.priceUpdate];
const LANGS = ["en", "es", "ja"];

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue({ ok: true });
});

describe("the prices of the actions in the platform", () => {
  it("shows the name, the code, the credits and whether it charges; off or at 0 is free", () => {
    renderIntl(
      <PricesAdmin
        languages={LANGS}
        permissions={ALL}
        prices={[
          price(),
          price({ id: 2, code: "share_link", name: "Share a link", credits: 0 }),
          price({
            id: 3,
            code: "old_report",
            name: "Old report",
            isActive: false,
            declared: false,
          }),
        ]}
      />,
    );
    const paid = screen.getByTestId("price-row-product_description");
    expect(paid).toHaveTextContent("Write a product description");
    // The code of the app is not on the list: it is folded in the dialog, for whoever writes that code
    expect(paid).not.toHaveTextContent("product_description");
    expect(within(paid).getByText("5")).toBeInTheDocument();
    expect(within(paid).getByText("Charges")).toBeInTheDocument();
    expect(within(screen.getByTestId("price-row-share_link")).getByText("Free")).toBeVisible();
    const gone = screen.getByTestId("price-row-old_report");
    expect(within(gone).getByText("Free")).toBeInTheDocument();
    expect(gone).toHaveTextContent("No longer in the app");
    // The code of the app declares the actions: there is nothing to create or delete, and the (i) says it
    expect(screen.getByRole("button", { name: "More about the actions" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /new|delete/i })).toBeNull();
  });

  it("names an action in the language of who looks, or with the original when it has no translation", () => {
    renderIntl(
      <PricesAdmin
        languages={LANGS}
        permissions={ALL}
        prices={[
          price({ translations: { es: { name: "Escribir la descripción de un producto" } } }),
          price({ id: 2, code: "share_link", name: "Share a link" }),
        ]}
      />,
      { locale: "es" },
    );
    expect(screen.getByTestId("price-row-product_description")).toHaveTextContent(
      "Escribir la descripción de un producto",
    );
    expect(screen.getByTestId("price-row-share_link")).toHaveTextContent("Share a link");
  });

  it("changes what an action costs, its name and whether it charges", async () => {
    const { user } = renderIntl(
      <PricesAdmin languages={LANGS} permissions={ALL} prices={[price()]} />,
    );
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const credits = screen.getByLabelText("Credits it costs");
    await user.clear(credits);
    expect(screen.getByText("Enter a whole number, 0 or more.")).toBeInTheDocument();
    expect(screen.getByTestId("price-save")).toBeDisabled();
    await user.type(credits, "8");
    const name = screen.getByLabelText("Name");
    await user.clear(name);
    expect(screen.getByText("Write a name.")).toBeInTheDocument();
    expect(screen.getByTestId("price-save")).toBeDisabled();
    await user.type(name, "Describe a product");
    await user.click(screen.getByRole("switch", { name: "Charge for this action" }));
    await user.click(screen.getByTestId("price-save"));
    expect(save).toHaveBeenCalledWith(
      1,
      {
        name: "Describe a product",
        description: "The AI writes the text of a product for your store",
        credits: 8,
        isActive: false,
      },
      null,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("translates the texts in one tab per language and sends only what changed", async () => {
    const translations = {
      es: { name: "Escribir la descripción de un producto", description: "Un texto de venta" },
    };
    const { user } = renderIntl(
      <PricesAdmin languages={LANGS} permissions={ALL} prices={[price({ translations })]} />,
    );
    await user.click(screen.getByRole("button", { name: "Edit" }));
    // An empty tab says so, and what people read meanwhile
    await user.click(screen.getByRole("tab", { name: "日本語 (not translated)" }));
    expect(
      screen.getByText("Empty: people read the original, “Write a product description”."),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Name (日本語)"), "商品説明を書く");
    await user.click(screen.getByRole("tab", { name: "Español" }));
    await user.clear(screen.getByLabelText("Description (Español)"));
    await user.click(screen.getByTestId("price-save"));
    expect(save).toHaveBeenCalledWith(1, expect.anything(), {
      ja: { name: "商品説明を書く" },
      es: { description: null },
    });
  });

  it("says what each field is for, and where the actions come from", async () => {
    const { user } = renderIntl(
      <PricesAdmin languages={LANGS} permissions={ALL} prices={[price()]} />,
    );
    await user.click(screen.getByRole("button", { name: "More about the actions" }));
    expect(screen.getByRole("note")).toHaveTextContent("such as “Write a product description”");
    expect(screen.getByRole("note")).toHaveTextContent("Opening or downloading a report");
    await user.click(screen.getByRole("button", { name: "Edit" }));
    // The dialog opens on the price, ready to write over it, and not on its (i)
    await waitFor(() => {
      expect(screen.getByLabelText("Credits it costs")).toHaveFocus();
    });
    expect(screen.queryByRole("note")).toBeNull();
    expect(screen.getAllByRole("button", { name: /^About / })).toHaveLength(4);
    await user.click(screen.getByRole("button", { name: "About Charge for this action" }));
    expect(screen.getByRole("note")).toHaveTextContent("charged like any other use of the AI");
    await user.click(screen.getByRole("button", { name: "About Name" }));
    expect(screen.getByRole("note")).toHaveTextContent("Example: Write a product description");
  });

  it("has nothing to translate with one language", async () => {
    const { user } = renderIntl(
      <PricesAdmin languages={["en"]} permissions={ALL} prices={[price()]} />,
    );
    await user.click(screen.getByRole("button", { name: "Edit" }));
    expect(screen.queryByTestId("translations")).toBeNull();
  });

  it("keeps the dialog open and says why when the price was not saved", async () => {
    save.mockResolvedValueOnce({ view: { kind: "unavailable" } });
    const { user } = renderIntl(
      <PricesAdmin languages={LANGS} permissions={ALL} prices={[price()]} />,
    );
    await user.click(screen.getByRole("button", { name: "Edit" }));
    await user.click(screen.getByTestId("price-save"));
    expect(await screen.findByRole("alert")).not.toBeEmptyDOMElement();
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("who can only read gets no button, and an app without actions says so", () => {
    const { unmount } = renderIntl(
      <PricesAdmin languages={LANGS} permissions={[P.priceRead]} prices={[price()]} />,
    );
    expect(screen.queryByRole("button", { name: "Edit" })).toBeNull();
    unmount();
    renderIntl(<PricesAdmin languages={LANGS} permissions={ALL} prices={[]} />);
    expect(screen.getByText("No action of the app costs credits.")).toBeInTheDocument();
  });
});

describe("what the person sees of the prices", () => {
  it("lists each action with its text and what it costs, in the words of the language", () => {
    const prices = [price(), price({ code: "one", name: "One", description: null, credits: 1 })];
    const { unmount } = renderIntl(<ActionPrices prices={prices} />);
    expect(screen.getByTestId("action-price-product_description")).toHaveTextContent(
      "Write a product descriptionThe AI writes the text of a product for your store5 credits",
    );
    expect(screen.getByTestId("action-price-one")).toHaveTextContent("One1 credit");
    unmount();
    renderIntl(<ActionPrices prices={prices} />, { locale: "ja" });
    expect(screen.getByTestId("action-price-product_description")).toHaveTextContent("5クレジット");
  });

  it("the history says in words what each movement was for, never a code", () => {
    const row = (patch: Partial<LedgerRow>): LedgerRow => ({
      id: 1,
      type: "consume",
      amount: -5,
      balanceAfter: 10,
      availableAfter: 10,
      reason: null,
      reference: null,
      action: null,
      usedBy: null,
      createdAt: "2026-12-09T10:00:00Z",
      payment: null,
      ...patch,
    });
    const none = { rows: [], total: 0, page: 1, size: 10 };
    const { rerender } = renderIntl(<HistoryList type={null} page={none} />);
    expect(screen.getByText("There are no movements yet.")).toBeTruthy();
    rerender(<HistoryList type="purchase" page={none} />);
    expect(screen.getByText("There are no movements of this type yet.")).toBeTruthy();
    rerender(
      <HistoryList
        type={null}
        prices={[price()]}
        page={{
          rows: [
            row({ id: 1, action: "product_description", reason: "product_description" }),
            row({ id: 2, action: "old_report", reason: "Weekly report" }),
            row({ id: 3, action: "old_report", reason: "action:old_report" }),
            row({ id: 4, reason: "chat ollama/qwen2.5:7b-instruct", usedBy: "Café Norte" }),
            row({ id: 5, type: "grant", amount: 100, reason: "plan pro (month 2)" }),
            row({ id: 6, type: "purchase", amount: 100, reason: "pack 3" }),
            row({ id: 7, type: "adjust", amount: 20, reason: "Sorry for the wait" }),
          ],
          total: 6,
          page: 1,
          size: 10,
        }}
      />,
    );
    expect(screen.getAllByTestId("history-use").map((cell) => cell.textContent)).toEqual([
      "Write a product description",
      "Weekly report",
      "Action of the app",
      "Chat with the AI · Café Norte",
      "Credits of the plan",
      "Pack of credits",
      "Sorry for the wait",
    ]);
  });

  it("a client whose agency pays sees what it used, without what was paid nor what is left", () => {
    const used: LedgerRow = {
      id: 1,
      type: "consume",
      amount: -5,
      balanceAfter: null,
      availableAfter: null,
      reason: "chat ollama/qwen2.5:7b-instruct",
      reference: null,
      action: null,
      usedBy: null,
      createdAt: "2026-12-09T10:00:00Z",
      payment: null,
    };
    renderIntl(
      <HistoryList type={null} clientUse page={{ rows: [used], total: 1, page: 1, size: 10 }} />,
    );
    expect(screen.getAllByRole("columnheader").map((cell) => cell.textContent)).toEqual([
      "Date",
      "Type",
      "Credits",
      "Detail",
    ]);
    expect(screen.queryByTestId("history-chip-all")).toBeNull();
    fireEvent.click(screen.getByTestId("history-row"));
    const detail = screen.getByTestId("history-detail");
    expect(detail).toHaveTextContent("Chat with the AI");
    expect(detail).not.toHaveTextContent("Balance after");
  });

  it("a purchase says what it cost, and its detail opens with the receipt to download", () => {
    const purchase: LedgerRow = {
      id: 7,
      type: "purchase",
      amount: 500,
      balanceAfter: 500,
      availableAfter: 500,
      reason: "Starter pack",
      reference: "payment:31",
      action: null,
      usedBy: null,
      createdAt: "2026-12-09T10:00:00Z",
      payment: {
        id: 31,
        reference: "PAY-31",
        amount: 999,
        amountDisplay: "9.99",
        currency: "USD",
        status: "succeeded",
        receiptId: "12",
        method: { type: "wallet", brand: "apple_pay", last4: null },
      },
      paid: "$9.99",
    };
    renderIntl(
      <HistoryList type={null} page={{ rows: [purchase], total: 1, page: 1, size: 10 }} />,
    );
    expect(screen.getByRole("columnheader", { name: "Credits" })).toBeTruthy();
    expect(screen.getByTestId("history-paid")).toHaveTextContent("$9.99");
    fireEvent.click(screen.getByRole("button", { name: /See the movement of/ }));
    const detail = screen.getByTestId("history-detail");
    expect(detail).toHaveTextContent("Apple Pay");
    expect(detail).toHaveTextContent("PAY-31");
    expect(screen.getByTestId("history-receipt-pdf")).toHaveAttribute(
      "href",
      "/billing/receipts/12/pdf",
    );
  });
});
