// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("../actions/mcp", () => ({ setCompanySwitchAction: vi.fn() }));

import { CompanySwitch } from "./company-switch";

describe("CompanySwitch", () => {
  it("makes the link to connect your own AI at least 24 px tall, a target for a finger", () => {
    renderIntl(<CompanySwitch allowed company="Panadería Luna" ownKeys />);
    // A link alone on its line (not inside a sentence) is a target of its own (WCAG 2.5.8)
    expect(screen.getByRole("link", { name: "Connect your own AI" })).toHaveClass(
      "inline-flex",
      "min-h-6",
    );
  });
});
