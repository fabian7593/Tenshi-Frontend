// @vitest-environment jsdom
import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../actions/files", () => ({ fileTextAction: vi.fn() }));
vi.mock("../actions/sources", () => ({ removeSourceAction: vi.fn(), shareSourceAction: vi.fn() }));
vi.mock("../use-add-source", () => ({
  useAddSource: () => ({ flow: { step: "idle" }, begin: vi.fn(), cancel: vi.fn() }),
}));

import { SourcesPanel } from "./sources-panel";

const draw = (add: boolean) =>
  renderIntl(
    <SourcesPanel
      rows={[]}
      shared={null}
      limits={null}
      rights={{ add, remove: add, share: false, download: false }}
    />,
  );

describe("the files of a company without any", () => {
  it("asks who may add them to add them", () => {
    draw(true);
    expect(screen.getByText(/Add the ones the AI should know/)).toBeInTheDocument();
  });

  it("tells who may only read them who adds them, not to add them", () => {
    draw(false);
    expect(screen.queryByText(/Add the ones the AI should know/)).toBeNull();
    expect(screen.getByText(/Whoever manages the company adds/)).toBeInTheDocument();
  });
});
