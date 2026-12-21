// @vitest-environment jsdom
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderIntl } from "../../../test/render";

const sent = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/features/uploads", () => ({
  trackFetch: (_file: File, answer: Promise<Response>) => answer,
}));
vi.mock("./actions/sources", () => ({
  addExtractedAction: vi.fn(),
  extractionAction: vi.fn(),
  shareSourceAction: vi.fn(),
  sourceLimitsAction: vi.fn(),
}));

import { useAddSource } from "./use-add-source";

// jsdom has no Blob.arrayBuffer (browsers do): read it as a browser would
const readBytes = (blob: Blob) =>
  new Promise<ArrayBuffer>((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      resolve(reader.result as ArrayBuffer);
    };
    reader.readAsArrayBuffer(blob);
  });
if (typeof Blob.prototype.arrayBuffer !== "function")
  Object.defineProperty(Blob.prototype, "arrayBuffer", {
    value(this: Blob) {
      return readBytes(this);
    },
  });

function Probe() {
  const adding = useAddSource(false);
  return (
    <>
      <input
        type="file"
        data-testid="pick"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file !== undefined) void adding.begin(file);
        }}
      />
      <p data-testid="problem">{adding.problem ?? ""}</p>
    </>
  );
}

const pick = (file: File) => {
  fireEvent.change(screen.getByTestId("pick"), { target: { files: [file] } });
};

describe("a file that cannot be added says why, and it stays", () => {
  it("an empty file is not sent", async () => {
    vi.stubGlobal("fetch", sent);
    renderIntl(<Probe />);
    pick(new File([], "vacio.pdf"));
    await waitFor(() => {
      expect(screen.getByTestId("problem")).toHaveTextContent(
        "«vacio.pdf» was not added. The file is empty. Choose another one.",
      );
    });
    expect(sent).not.toHaveBeenCalled();
  });

  it("a program renamed as a PDF is not sent either", async () => {
    vi.stubGlobal("fetch", sent);
    renderIntl(<Probe />);
    pick(new File(["MZ\u0090\u0000program"], "programa.pdf"));
    await waitFor(() => {
      expect(screen.getByTestId("problem")).toHaveTextContent(
        "«programa.pdf» was not added. It is not really a PDF or a Word file",
      );
    });
    expect(sent).not.toHaveBeenCalled();
  });
});
