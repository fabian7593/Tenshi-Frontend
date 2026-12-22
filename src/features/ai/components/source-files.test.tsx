// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../../test/render";
import type { SourceRow } from "../sources-rules";

const { fileText } = vi.hoisted(() => ({ fileText: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("../actions/files", () => ({ fileTextAction: fileText }));
vi.mock("../actions/sources", () => ({ removeSourceAction: vi.fn(), shareSourceAction: vi.fn() }));

import { SourceTable } from "./source-table";

const row = (patch: Partial<SourceRow> = {}): SourceRow => ({
  id: 7,
  name: "policy.pdf",
  status: "indexed",
  chars: 6000,
  error: null,
  uploadedBy: "Ana",
  fromAgency: false,
  shared: false,
  updated: "2026-12-01T10:00:00.000Z",
  ...patch,
});
const draw = (download: boolean, rows = [row()]) =>
  renderIntl(
    <SourceTable
      rows={rows}
      rights={{ add: false, remove: false, share: false, download }}
      empty=""
    />,
  );

const fetchMock = vi.fn();
const saved = vi.fn(() => "blob:x");
beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
  URL.createObjectURL = saved;
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe("the files of the sources (3.1.27)", () => {
  it("every reader opens a file and reads its text; a role without the permission has no way to download it", async () => {
    fileText.mockResolvedValue({
      ok: true,
      file: { kind: "pdf", text: "Seven days to return.", cut: true, canDownload: false },
    });
    draw(false);
    expect(screen.queryByTestId("ai-source-download")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Open policy.pdf" }));
    expect(await screen.findByTestId("ai-file-text")).toHaveTextContent("Seven days to return.");
    expect(fileText).toHaveBeenCalledWith({ id: 7, conversationId: null });
    expect(screen.queryByTestId("ai-file-download")).toBeNull();
    expect(screen.getByTestId("ai-file-no-download")).toBeInTheDocument();
  });

  it("who may take it downloads the file itself, from the list and from the reader", async () => {
    fileText.mockResolvedValue({
      ok: true,
      file: { kind: "pdf", text: "Seven days.", cut: false, canDownload: true },
    });
    fetchMock.mockImplementation(() => Promise.resolve(new Response("%PDF")));
    draw(true);
    fireEvent.click(screen.getByTestId("ai-source-download"));
    await waitFor(() => {
      expect(saved).toHaveBeenCalledTimes(1);
    });
    expect(fetchMock).toHaveBeenCalledWith("/ai/sources/file?id=7", { method: "POST" });
    fireEvent.click(screen.getByTestId("ai-source-open"));
    fireEvent.click(await screen.findByTestId("ai-file-download"));
    await waitFor(() => {
      expect(saved).toHaveBeenCalledTimes(2);
    });
  });

  it("a file without text yet does not open, and a text that cannot be read says why", async () => {
    draw(true, [row({ chars: 0, status: "queued" }), row({ id: 8, name: "notes.md" })]);
    expect(screen.getAllByTestId("ai-source-open")).toHaveLength(1);
    fileText.mockResolvedValue({ view: { kind: "unavailable" } });
    fireEvent.click(screen.getByTestId("ai-source-open"));
    expect(await screen.findByRole("alert")).not.toBeEmptyDOMElement();
  });

  it("an agency sees what its switch does: a column says it is shared with its clients", () => {
    renderIntl(
      <SourceTable
        rows={[row({ shared: true })]}
        rights={{ add: false, remove: true, share: true, download: false }}
        empty=""
      />,
    );
    expect(screen.getByRole("columnheader", { name: "Shared with clients" })).toBeVisible();
    const toggle = screen.getByRole("switch", { name: "Share policy.pdf with my clients" });
    expect(toggle).toBeChecked();
    // Its knob is drawn: the switch does not look like a plain pill
    expect(toggle.querySelector("span")).not.toHaveClass("sr-only");
    expect(toggle).not.toHaveClass("[&>span:last-child]:sr-only");
  });
});
