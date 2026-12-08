import { describe, expect, it } from "vitest";
import {
  isPlanBlock,
  isUploadsOff,
  logoProblemOf,
  readAccent,
  readOptional,
  slugIssue,
} from "./rules";

const limits = { slugMin: 3, slugMax: 40 };

describe("slugIssue", () => {
  it("accepts an empty slug (no own address) and a good one", () => {
    expect(slugIssue("", limits)).toBeNull();
    expect(slugIssue("acme-studio", limits)).toBeNull();
    expect(slugIssue("a1b", limits)).toBeNull();
  });

  it("says too short and too long with the number", () => {
    expect(slugIssue("ab", limits)?.issues).toEqual([
      { field: "slug", code: "too_short", params: { min: 3 } },
    ]);
    expect(slugIssue("a".repeat(41), limits)?.issues).toEqual([
      { field: "slug", code: "too_long", params: { max: 40 } },
    ]);
  });

  it("refuses double hyphens, edges with a hyphen, capitals, spaces and the reserved words", () => {
    for (const slug of [
      "a--b",
      "-abc",
      "abc-",
      "Abc",
      "a b c",
      "ab_c",
      "admin",
      "api",
      "login",
      "www",
      "app",
    ])
      expect(slugIssue(slug, limits)?.issues?.[0]?.code).toBe("invalid");
  });
});

describe("logoProblemOf", () => {
  const rules = { logoMaxBytes: 512 * 1024, logoTypes: ["image/png", "image/jpeg", "image/webp"] };

  it("accepts a file of an allowed type up to the limit, to the byte", () => {
    expect(logoProblemOf({ size: 512 * 1024, type: "image/png" }, rules)).toBeNull();
  });

  it("refuses one byte over, and a type that is not an allowed image", () => {
    expect(logoProblemOf({ size: 512 * 1024 + 1, type: "image/webp" }, rules)).toBe("size");
    expect(logoProblemOf({ size: 10, type: "image/svg+xml" }, rules)).toBe("type");
    expect(logoProblemOf({ size: 10, type: "" }, rules)).toBe("type");
  });
});

describe("the fields of the form", () => {
  it("reads an accent as a color, as nothing, or as wrong", () => {
    expect(readAccent("#ABCDEF")).toBe("#abcdef");
    expect(readAccent("  ")).toBeNull();
    expect(readAccent(null)).toBeNull();
    expect(readAccent("blue")).toBeUndefined();
  });

  it("reads an optional text trimmed, empty as none and too long as false", () => {
    expect(readOptional(" Bella ", 10)).toBe("Bella");
    expect(readOptional("", 10)).toBeNull();
    expect(readOptional(null, 10)).toBeNull();
    expect(readOptional("x".repeat(11), 10)).toBe(false);
  });

  it("names the refusals the page words differently", () => {
    expect(isPlanBlock({ kind: "refused", reason: "feature_not_in_plan" })).toBe(true);
    expect(isPlanBlock({ kind: "refused", reason: "slug_taken" })).toBe(false);
    expect(isPlanBlock(undefined)).toBe(false);
    expect(isUploadsOff({ kind: "notFound", reason: "uploads_off" })).toBe(true);
    expect(isUploadsOff(undefined)).toBe(false);
  });
});
