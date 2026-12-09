import { describe, expect, it } from "vitest";
import {
  DEFAULT_COMPARE,
  compareImages,
  describeComparison,
  type RawImage,
} from "./gallery-compare";

/** A picture of one color (RGBA). */
function flat(width: number, height: number, rgba: [number, number, number, number]): RawImage {
  const data = new Uint8Array(width * height * 4);
  for (let at = 0; at < data.length; at += 4) data.set(rgba, at);
  return { width, height, data };
}

describe("compareImages", () => {
  it("says the same for two equal pictures", () => {
    const result = compareImages(flat(10, 10, [5, 7, 10, 255]), flat(10, 10, [5, 7, 10, 255]));
    expect(result).toMatchObject({ same: true, differentPixels: 0, totalPixels: 100, ratio: 0 });
  });

  it("forgives the noise of the render: a small change of color in every pixel", () => {
    const result = compareImages(
      flat(10, 10, [100, 100, 100, 255]),
      flat(10, 10, [110, 95, 100, 255]),
    );
    expect(result.same).toBe(true);
    expect(result.differentPixels).toBe(0);
  });

  it("forgives a few different pixels and refuses a moved element", () => {
    const base = flat(100, 100, [0, 0, 0, 255]);
    const few = flat(100, 100, [0, 0, 0, 255]);
    few.data.set([255, 255, 255, 255], 0);
    expect(compareImages(base, few)).toMatchObject({ same: true, differentPixels: 1 });
    const moved = flat(100, 100, [0, 0, 0, 255]);
    for (let pixel = 0; pixel < 500; pixel += 1) moved.data.set([255, 255, 255, 255], pixel * 4);
    const result = compareImages(base, moved);
    expect(result).toMatchObject({ same: false, differentPixels: 500 });
    expect(result.ratio).toBeCloseTo(0.05);
  });

  it("notices a change in the alpha channel and takes the options of the caller", () => {
    const opaque = flat(4, 4, [9, 9, 9, 255]);
    const clear = flat(4, 4, [9, 9, 9, 0]);
    expect(compareImages(opaque, clear).same).toBe(false);
    const strict = { channelTolerance: 0, maxDifferentRatio: 0 };
    expect(compareImages(flat(4, 4, [1, 1, 1, 255]), flat(4, 4, [2, 1, 1, 255]), strict).same).toBe(
      false,
    );
    expect(DEFAULT_COMPARE.channelTolerance).toBeGreaterThan(0);
  });

  it("always refuses pictures of different sizes, and accepts two empty ones", () => {
    const result = compareImages(flat(10, 10, [0, 0, 0, 255]), flat(10, 12, [0, 0, 0, 255]));
    expect(result).toMatchObject({ same: false, sizeMismatch: true, ratio: 1, totalPixels: 120 });
    expect(compareImages(flat(0, 0, [0, 0, 0, 0]), flat(0, 0, [0, 0, 0, 0])).same).toBe(true);
  });
});

describe("describeComparison", () => {
  it("writes one line per file", () => {
    const same = compareImages(flat(2, 2, [0, 0, 0, 255]), flat(2, 2, [0, 0, 0, 255]));
    expect(describeComparison("a.png", same)).toBe("a.png: same (0.00% of the pixels differ)");
    const other = compareImages(flat(2, 2, [0, 0, 0, 255]), flat(2, 2, [255, 255, 255, 255]));
    expect(describeComparison("b.png", other)).toBe(
      "b.png: DIFFERENT (100.00% of the pixels differ)",
    );
    const size = compareImages(flat(2, 2, [0, 0, 0, 255]), flat(3, 2, [0, 0, 0, 255]));
    expect(describeComparison("c.png", size)).toBe("c.png: different size");
    expect(describeComparison("d.png", "missing")).toContain("missing");
  });
});
