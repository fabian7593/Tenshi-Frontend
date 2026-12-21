import { describe, expect, it } from "vitest";
import {
  extractionProblem,
  fileKindOf,
  isPending,
  pagesOf,
  readsAgencyFiles,
  roomForOneMore,
  type ExtractionView,
  type SourceLimits,
} from "./sources-rules";

const extraction = (over: Partial<ExtractionView>): ExtractionView => ({
  id: 1,
  status: "completed",
  pages: 3,
  chars: 1200,
  truncated: false,
  failed: false,
  ...over,
});

const limits = (used: number, limit: number | null): SourceLimits => ({
  documents: { used, limit },
  storageMb: { used: 0, limit: null },
  maxFileMb: null,
  maxDocumentChars: 1_000_000,
  indexCredits: null,
});

describe("the rules of the sources", () => {
  it("reads a text file as it is and extracts a PDF or a Word file; nothing else", () => {
    expect(fileKindOf("Policy.md")).toBe("text");
    expect(fileKindOf("notes.TXT")).toBe("text");
    expect(fileKindOf("Catalog 2027.pdf")).toBe("extracted");
    expect(fileKindOf("menu.docx")).toBe("extracted");
    expect(fileKindOf("photo.png")).toBeNull();
    expect(fileKindOf("old.doc")).toBeNull();
    expect(fileKindOf("pdf")).toBeNull();
  });

  it("counts pages by the text, at least one", () => {
    expect(pagesOf(0)).toBe(1);
    expect(pagesOf(1300)).toBe(1);
    expect(pagesOf(9000)).toBe(3);
  });

  it("asks again only while a file is waiting or being read", () => {
    expect(isPending({ status: "queued" })).toBe(true);
    expect(isPending({ status: "indexing" })).toBe(true);
    expect(isPending({ status: "indexed" })).toBe(false);
    expect(isPending({ status: "failed" })).toBe(false);
  });

  it("says a failed or empty extraction in words, and nothing for a good one", () => {
    expect(extractionProblem(extraction({}))).toBeNull();
    expect(extractionProblem(extraction({ status: "failed", failed: true }))).toBe("unreadable");
    // A scan: read, but with no text in it
    expect(extractionProblem(extraction({ chars: 0 }))).toBe("noText");
    expect(extractionProblem(extraction({ status: "running", chars: 0 }))).toBeNull();
  });

  it("fits one more file while the plan has room or sets no limit", () => {
    expect(roomForOneMore(limits(12, 50))).toBe(true);
    expect(roomForOneMore(limits(50, 50))).toBe(false);
    expect(roomForOneMore(limits(900, null))).toBe(true);
  });
});

describe("the files an agency shares", () => {
  it("are listed in a client workspace, also to its own people, who see it as a company", () => {
    expect(readsAgencyFiles("client")).toBe(true);
    expect(readsAgencyFiles("company")).toBe(true);
    expect(readsAgencyFiles("agency")).toBe(false);
    expect(readsAgencyFiles("personal")).toBe(false);
  });
});
