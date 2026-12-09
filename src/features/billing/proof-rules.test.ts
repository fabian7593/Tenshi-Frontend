import { describe, expect, it } from "vitest";
import {
  PROOF_MAX_BYTES,
  PROOF_TYPES,
  formatSize,
  hasPreview,
  proofFailureOf,
  proofAcceptOf,
  proofLimitsOf,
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

  it("takes the limits of the backend and falls back to the defaults for what it did not say", () => {
    expect(proofLimitsOf({ proofMaxBytes: null, proofTypes: null })).toEqual({
      maxBytes: PROOF_MAX_BYTES,
      types: PROOF_TYPES,
    });
    const limits = proofLimitsOf({ proofMaxBytes: 1000, proofTypes: ["application/pdf"] });
    expect(limits).toEqual({ maxBytes: 1000, types: ["application/pdf"] });
    expect(proofProblemOf({ type: "image/png", size: 10 }, limits)).toBe("type");
    expect(proofProblemOf({ type: "application/pdf", size: 1001 }, limits)).toBe("size");
    expect(proofProblemOf({ type: "application/pdf", size: 1000 }, limits)).toBeNull();
    // An empty list or a zero limit is not a limit: the defaults stay
    expect(proofLimitsOf({ proofMaxBytes: 0, proofTypes: [] })).toEqual({
      maxBytes: PROOF_MAX_BYTES,
      types: PROOF_TYPES,
    });
  });

  it("builds the accept of the file input from the types", () => {
    expect(proofAcceptOf({ maxBytes: 1, types: ["application/pdf", "image/jpeg"] })).toBe(
      ".pdf,.jpg,.jpeg,application/pdf,image/jpeg",
    );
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
