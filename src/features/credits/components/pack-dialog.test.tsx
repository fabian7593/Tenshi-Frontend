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
    <PacksAdmin
      packs={packs}
      languages={["en"]}
      currency="USD"
      permissions={[P.packCreate, P.packUpdate]}
    />,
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

  it("is in the one currency of the project: the price says it in words, and nobody chooses another one", async () => {
    const { user } = draw([]);
    await user.click(screen.getByTestId("pack-new"));
    expect(
      await screen.findByText(
        "In US dollars, the currency of the whole project. For example 7.00.",
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole("combobox", { name: "Currency" })).toBeNull();
  });

  it("is in the language of the person", async () => {
    const { user } = renderIntl(
      <PacksAdmin packs={[]} languages={["es"]} currency="USD" permissions={[P.packCreate]} />,
      { locale: "es" },
    );
    await user.click(screen.getByTestId("pack-new"));
    await user.click(screen.getByRole("button", { name: "Sobre Precio" }));
    expect(screen.getByRole("note")).toHaveTextContent("Se paga una vez, no cada mes.");
  });
});
