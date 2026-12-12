// @vitest-environment jsdom
import { fireEvent, screen, within } from "@testing-library/react";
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
  code: "export_pdf",
  name: "Export to PDF",
  description: "A report as a PDF file",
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
    const paid = screen.getByTestId("price-row-export_pdf");
    expect(paid).toHaveTextContent("Export to PDF");
    expect(paid).toHaveTextContent("export_pdf");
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

  it("changes what an action costs, its name and whether it charges", async () => {
    const { user } = renderIntl(
      <PricesAdmin languages={LANGS} permissions={ALL} prices={[price()]} />,
    );
    await user.click(screen.getByRole("button", { name: "Edit" }));
    const credits = screen.getByLabelText(/Credits it costs/);
    await user.clear(credits);
    expect(screen.getByText("Enter a whole number, 0 or more.")).toBeInTheDocument();
    expect(screen.getByTestId("price-save")).toBeDisabled();
    await user.type(credits, "8");
    const name = screen.getByLabelText("Name");
    await user.clear(name);
    expect(screen.getByText("Write a name.")).toBeInTheDocument();
    expect(screen.getByTestId("price-save")).toBeDisabled();
    await user.type(name, "Download a PDF");
    await user.click(screen.getByRole("switch", { name: "Charge for this action" }));
    await user.click(screen.getByTestId("price-save"));
    expect(save).toHaveBeenCalledWith(
      1,
      {
        name: "Download a PDF",
        description: "A report as a PDF file",
        credits: 8,
        isActive: false,
      },
      null,
    );
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(refresh).toHaveBeenCalled();
  });

  it("translates the texts in one tab per language and sends only what changed", async () => {
    const translations = { es: { name: "Exportar a PDF", description: "Un informe" } };
    const { user } = renderIntl(
      <PricesAdmin languages={LANGS} permissions={ALL} prices={[price({ translations })]} />,
    );
    await user.click(screen.getByRole("button", { name: "Edit" }));
    // An empty tab says so, and what people read meanwhile
    await user.click(screen.getByRole("tab", { name: "日本語 (not translated)" }));
    expect(
      screen.getByText("Empty: people read the original, “Export to PDF”."),
    ).toBeInTheDocument();
    await user.type(screen.getByLabelText("Name (日本語)"), "PDFに書き出す");
    await user.click(screen.getByRole("tab", { name: "Español" }));
    await user.clear(screen.getByLabelText("Description (Español)"));
    await user.click(screen.getByTestId("price-save"));
    expect(save).toHaveBeenCalledWith(1, expect.anything(), {
      ja: { name: "PDFに書き出す" },
      es: { description: null },
    });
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
    expect(screen.getByTestId("action-price-export_pdf")).toHaveTextContent(
      "Export to PDFA report as a PDF file5 credits",
    );
    expect(screen.getByTestId("action-price-one")).toHaveTextContent("One1 credit");
    unmount();
    renderIntl(<ActionPrices prices={prices} />, { locale: "ja" });
    expect(screen.getByTestId("action-price-export_pdf")).toHaveTextContent("5クレジット");
  });

  it("the history names the action, or says its code when it has no price today", () => {
    const row = (patch: Partial<LedgerRow>): LedgerRow => ({
      id: 1,
      type: "consume",
      amount: -5,
      balanceAfter: 10,
      reservedAfter: 0,
      availableAfter: 10,
      reason: null,
      reference: null,
      action: null,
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
            row({ id: 1, action: "export_pdf", reason: "export_pdf" }),
            row({ id: 2, action: "old_report" }),
            row({ id: 3, reason: "Starter pack" }),
            row({ id: 4 }),
          ],
          total: 4,
          page: 1,
          size: 10,
        }}
      />,
    );
    const [named, coded, plain] = screen.getAllByTestId("history-row");
    expect(named).toHaveTextContent("Export to PDF");
    expect(named).not.toHaveTextContent("export_pdf");
    expect(coded).toHaveTextContent("old_report");
    expect(plain).toHaveTextContent("Starter pack");
  });

  it("a purchase says what it cost, and its detail opens with the receipt to download", () => {
    const purchase: LedgerRow = {
      id: 7,
      type: "purchase",
      amount: 500,
      balanceAfter: 500,
      reservedAfter: 0,
      availableAfter: 500,
      reason: "Starter pack",
      reference: "payment:31",
      action: null,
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
