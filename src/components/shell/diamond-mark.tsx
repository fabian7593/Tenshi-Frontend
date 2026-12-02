import { cn } from "@/components/ui";

/**
 * The diamond of the Tenshi logo: sky-blue lines with a blue glow and its open gaps, traced from the original
 * artwork. Colors come from the theme tokens (`--logo-*`), so the mark reads on dark and on white backgrounds; the
 * brand panel of the sign-in page is always dark and uses `tone="brand"`. The stroke keeps the same width in pixels
 * at every size (non-scaling), so the mark reads at 24 px in the menu and at 160 px on the sign-in page.
 */
const LINES = [
  "M24.2 7.2H93",
  "M98.5 7.2h8.3",
  "M24.2 7.2 5.5 35.2",
  "M106.8 7.2l16.4 28",
  "M5.5 35.2h28.8",
  "M43.2 35.2h58.1",
  "M107.2 35.2h16",
  "M24.2 7.2l19 28L64.5 7.2 84 35.2l22.8-28",
  "M5.5 35.2l41.3 54.8",
  "M51.3 96.6l11.9 16.9",
  "M123.2 35.2l-60 78.3",
  "M43.2 35.2l20 78.3",
  "M84 35.2l-4.3 16.8",
  "M78.3 59.2l-15.1 54.3",
];

const VIEW_WIDTH = 124.5;
const VIEW_HEIGHT = 113;

/** One filter with several shadows: a tight glow around the lines and, on the big mark, a soft halo. */
function glowFilter(prefix: "--logo" | "--brand-logo", strong: boolean): string {
  const tight = `drop-shadow(0 0 1px var(${prefix}-glow)) drop-shadow(0 0 ${strong ? 3 : 1.5}px var(${prefix}-glow))`;
  return strong ? `${tight} drop-shadow(0 0 14px var(${prefix}-halo))` : tight;
}

export function DiamondMark({
  size = 30,
  strokeWidth,
  glow = "normal",
  tone = "theme",
  className,
}: {
  /** Width in pixels; the height keeps the proportion of the artwork. */
  size?: number;
  /** Width of the lines in pixels (default grows with the size). */
  strokeWidth?: number;
  /** "strong" for the big mark of the sign-in page. */
  glow?: "normal" | "strong";
  /** "theme" follows light or dark; "brand" is for the always-dark brand panel. */
  tone?: "theme" | "brand";
  className?: string;
}) {
  const width = strokeWidth ?? Math.max(1.8, size / 26);
  const prefix = tone === "brand" ? "--brand-logo" : "--logo";
  return (
    <svg
      viewBox={`2 4 ${VIEW_WIDTH} ${VIEW_HEIGHT}`}
      width={size}
      height={Math.round((size * VIEW_HEIGHT) / VIEW_WIDTH)}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 fill-none", className)}
      style={{ stroke: `var(${prefix}-line)`, filter: glowFilter(prefix, glow === "strong") }}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {LINES.map((d) => (
        <path key={d} d={d} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
