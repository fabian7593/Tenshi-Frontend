// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { CREDIT_PERMISSIONS as P } from "../state";
import type { PackRow } from "./pack-dialog";

const { save } = vi.hoisted(() => ({ save: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../actions/platform", () => ({ savePackAction: save, deletePackAction: vi.fn() }));

import { PacksAdmin } from "./packs-admin";

const pack: PackRow = {
  id: 1,
  name: "Starter",
  credits: 500,
  price: 500,
  currency: "USD",
  isActive: true,
  sortOrder: 0,
  translations: {},
  priceText: "$5.00",
};
const draw = (packs: readonly PackRow[]) =>
  renderIntl(
    <PacksAdmin packs={packs} languages={["en"]} permissions={[P.packCreate, P.packUpdate]} />,
  );

beforeEach(() => {
  vi.clearAllMocks();
  save.mockResolvedValue({ ok: true });
});

describe("the fields of a credit pack", () => {
  it("each one says what it is for, and the dialog opens on the name, not on its (i)", async () => {
    const { user } = draw([]);
    await user.click(screen.getByTestId("pack-new"));
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveFocus();
    });
    expect(screen.queryByRole("note")).toBeNull();
    for (const [field, text] of [
      ["Name", "Example: Starter"],
      ["Credits", "Example: 500"],
      ["Price", "Paid once, not every month"],
      ["Currency", "Your payment provider has to accept it"],
      ["Order", "from the smallest to the biggest"],
      ["On sale", "keeps the credits"],
    ] as const) {
      await user.click(screen.getByRole("button", { name: `About ${field}` }));
      expect(screen.getByRole("note")).toHaveTextContent(text);
    }
  });

  it("a pack that exists keeps the help of what can still change, and closing gives the focus back", async () => {
    const { user } = draw([pack]);
    const edit = screen.getByRole("button", { name: "Edit" });
    await user.click(edit);
    await waitFor(() => {
      expect(screen.getByLabelText("Name")).toHaveFocus();
    });
    const tips = screen.getAllByRole("button", { name: /^About / });
    expect(tips.map((tip) => tip.getAttribute("aria-label"))).toEqual([
      "About Name",
      "About Order",
      "About On sale",
    ]);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => {
      expect(edit).toHaveFocus();
    });
  });

  it("chooses the currency by its name, never typing three letters", async () => {
    const { user } = draw([]);
    await user.click(screen.getByTestId("pack-new"));
    const currency = await screen.findByRole("combobox", { name: "Currency" });
    expect(currency).toHaveTextContent("US Dollar (USD)");
    await user.click(currency);
    await user.type(screen.getByPlaceholderText("Search a currency"), "Costa Rican");
    await user.click(screen.getByRole("option", { name: "Costa Rican Colón (CRC)" }));
    expect(currency).toHaveTextContent("Costa Rican Colón (CRC)");
  });

  it("is in the language of the person", async () => {
    const { user } = renderIntl(
      <PacksAdmin packs={[]} languages={["es"]} permissions={[P.packCreate]} />,
      { locale: "es" },
    );
    await user.click(screen.getByTestId("pack-new"));
    await user.click(screen.getByRole("button", { name: "Sobre Precio" }));
    expect(screen.getByRole("note")).toHaveTextContent("Se paga una vez, no cada mes.");
  });
});
