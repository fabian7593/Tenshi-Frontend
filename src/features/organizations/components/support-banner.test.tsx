// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import { SupportBanner } from "./support-banner";

const until = "2026-12-10T15:40:00.000Z";

describe("SupportBanner", () => {
  it("says where the visit is, what it may do, when it ends and offers the way out", async () => {
    const leave = vi.fn(() => Promise.resolve());
    const { user } = renderIntl(
      <SupportBanner
        companyName="Acme Inc."
        mode="read"
        until={until}
        reason="Ticket 4821"
        leave={leave}
      />,
    );
    const banner = screen.getByTestId("support-banner");
    expect(banner).toHaveAttribute("data-mode", "read");
    expect(banner).toHaveTextContent("You are in Acme Inc. as support");
    expect(banner).toHaveTextContent("view only");
    expect(banner).toHaveTextContent(/ends at \d{2}:\d{2}/);
    expect(banner).toHaveTextContent("Reason: Ticket 4821");
    expect(banner.querySelector("time")).toHaveAttribute("datetime", until);
    await user.click(screen.getByRole("button", { name: "Leave support" }));
    expect(leave).toHaveBeenCalledTimes(1);
  });

  it("speaks Spanish and tells the write mode", () => {
    renderIntl(
      <SupportBanner
        companyName="Acme Inc."
        mode="write"
        until={until}
        reason="Ticket"
        leave={vi.fn(() => Promise.resolve())}
      />,
      { locale: "es" },
    );
    const banner = screen.getByTestId("support-banner");
    expect(banner).toHaveAttribute("data-mode", "write");
    expect(banner).toHaveTextContent("Estás en Acme Inc. como soporte");
    expect(banner).toHaveTextContent("ver y actuar");
    expect(screen.getByRole("button", { name: "Salir de soporte" })).toBeInTheDocument();
  });
});
