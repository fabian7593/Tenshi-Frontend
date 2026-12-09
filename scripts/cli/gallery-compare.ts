/**
 * Compares two screenshots of the gallery of templates with a tolerance. The same page drawn twice never gives the same
 * pixels (anti-aliasing, the clock, the order in which the fonts arrive), so "the same bytes" is the wrong question: the
 * question is whether a person would see a difference. Pure: it takes decoded pictures, not files.
 */

export interface RawImage {
  width: number;
  height: number;
  /** RGBA, 4 bytes per pixel, row after row. */
  data: Uint8Array;
}

export interface CompareOptions {
  /** A pixel counts as different when any channel differs by more than this (0 to 255). */
  channelTolerance: number;
  /** The pictures are the same while at most this fraction of the pixels is different. */
  maxDifferentRatio: number;
}

/** What the gallery accepts: noise of the render stays under it, a moved or missing element goes over it. */
export const DEFAULT_COMPARE: CompareOptions = { channelTolerance: 24, maxDifferentRatio: 0.01 };

export interface Comparison {
  same: boolean;
  /** The pictures have a different size (always a difference). */
  sizeMismatch: boolean;
  differentPixels: number;
  totalPixels: number;
  /** `differentPixels / totalPixels`, 0 to 1. */
  ratio: number;
}

export function compareImages(
  a: RawImage,
  b: RawImage,
  options: CompareOptions = DEFAULT_COMPARE,
): Comparison {
  if (a.width !== b.width || a.height !== b.height) {
    return {
      same: false,
      sizeMismatch: true,
      differentPixels: Math.max(a.width * a.height, b.width * b.height),
      totalPixels: Math.max(a.width * a.height, b.width * b.height),
      ratio: 1,
    };
  }
  const totalPixels = a.width * a.height;
  let differentPixels = 0;
  for (let pixel = 0; pixel < totalPixels; pixel += 1) {
    const at = pixel * 4;
    for (let channel = 0; channel < 4; channel += 1) {
      const left = a.data[at + channel] ?? 0;
      const right = b.data[at + channel] ?? 0;
      if (Math.abs(left - right) > options.channelTolerance) {
        differentPixels += 1;
        break;
      }
    }
  }
  const ratio = totalPixels === 0 ? 0 : differentPixels / totalPixels;
  return {
    same: ratio <= options.maxDifferentRatio,
    sizeMismatch: false,
    differentPixels,
    totalPixels,
    ratio,
  };
}

/** One line for the report of a comparison: the name, the verdict and how much differs. */
export function describeComparison(name: string, result: Comparison | "missing"): string {
  if (result === "missing") return `${name}: missing in the gallery of the repository`;
  if (result.sizeMismatch) return `${name}: different size`;
  const percent = (result.ratio * 100).toFixed(2);
  return `${name}: ${result.same ? "same" : "DIFFERENT"} (${percent}% of the pixels differ)`;
}
