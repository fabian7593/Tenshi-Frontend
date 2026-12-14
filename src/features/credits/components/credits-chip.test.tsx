// @vitest-environment jsdom
import { screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { announceCreditsChanged } from "@/lib/credits-changed";
import { renderIntl } from "../../../../test/render";

const { load } = vi.hoisted(() => ({ load: vi.fn() }));
vi.mock("next/navigation", () => ({ usePathname: () => "/ai/chat" }));
vi.mock("../actions/wallet", () => ({ loadChipAction: load }));

import { CreditsChip } from "./credits-chip";

afterEach(() => {
  vi.clearAllMocks();
});

describe("the balance chip of the top bar", () => {
  it("reads the credits again as soon as the page says they changed", async () => {
    load.mockResolvedValueOnce(590).mockResolvedValueOnce(588);
    renderIntl(<CreditsChip />);
    expect(await screen.findByTestId("credits-chip")).toHaveTextContent("590");
    // An answer of the AI was charged: no waiting for the next minute or page
    announceCreditsChanged();
    await waitFor(() => {
      expect(screen.getByTestId("credits-chip")).toHaveTextContent("588");
    });
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("draws nothing where there is no wallet to show", async () => {
    load.mockResolvedValue(null);
    renderIntl(<CreditsChip />);
    await waitFor(() => {
      expect(load).toHaveBeenCalled();
    });
    expect(screen.queryByTestId("credits-chip")).toBeNull();
  });
});
