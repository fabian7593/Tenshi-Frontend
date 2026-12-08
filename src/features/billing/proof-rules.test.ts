import { describe, expect, it } from "vitest";
import {
  PROOF_MAX_BYTES,
  formatSize,
  hasPreview,
  proofFailureOf,
  proofProblemOf,
} from "./proof-rules";

describe("the receipt of a transfer", () => {
  it("accepts an image or a PDF up to the limit", () => {
    for (const type of ["image/png", "image/jpeg", "image/webp", "application/pdf"])
      expect(proofProblemOf({ type, size: 1000 })).toBeNull();
    expect(proofProblemOf({ type: "image/png", size: PROOF_MAX_BYTES })).toBeNull();
  });

  it("refuses an empty file, another type and a file that is too big", () => {
    expect(proofProblemOf({ type: "image/png", size: 0 })).toBe("empty");
    expect(proofProblemOf({ type: "text/html", size: 10 })).toBe("type");
    expect(proofProblemOf({ type: "image/svg+xml", size: 10 })).toBe("type");
    expect(proofProblemOf({ type: "image/png", size: PROOF_MAX_BYTES + 1 })).toBe("size");
  });

  it("draws a preview of an image and not of a PDF", () => {
    expect(hasPreview("image/png")).toBe(true);
    expect(hasPreview("application/pdf")).toBe(false);
  });

  it("explains a refused upload from the status", () => {
    expect(proofFailureOf(413)).toBe("size");
    expect(proofFailureOf(400)).toBe("type");
    expect(proofFailureOf(403)).toBe("forbidden");
    expect(proofFailureOf(409)).toBe("closed");
    expect(proofFailureOf(404)).toBe("closed");
    expect(proofFailureOf(429)).toBe("tooMany");
    expect(proofFailureOf(500)).toBe("other");
  });

  it("writes sizes", () => {
    expect(formatSize(500)).toBe("500 B");
    expect(formatSize(2048)).toBe("2 KB");
    expect(formatSize(5 * 1024 * 1024)).toBe("5.0 MB");
  });
});
