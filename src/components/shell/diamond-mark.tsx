import { cn } from "@/components/ui";
import { DIAMOND_LINES, DIAMOND_VIEW } from "@/lib/design/app-icon";

/** One filter with several shadows: a tight glow around the lines and, on the big mark, a soft halo. */
function glowFilter(prefix: "--logo" | "--brand-logo", strong: boolean): string {
  const tight = `drop-shadow(0 0 1px var(${prefix}-glow)) drop-shadow(0 0 ${strong ? 3 : 1.5}px var(${prefix}-glow))`;
  return strong ? `${tight} drop-shadow(0 0 14px var(${prefix}-halo))` : tight;
}

/**
 * The diamond of the Tenshi logo: sky-blue lines with a blue glow and its open gaps, traced from the original
 * artwork. Colors come from the theme tokens (`--logo-*`), so the mark reads on dark and on white backgrounds; the
 * brand panel of the sign-in page is always dark and uses `tone="brand"`. The stroke keeps the same width in pixels
 * at every size (non-scaling), so the mark reads at 24 px in the menu and at 160 px on the sign-in page.
 */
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
      viewBox={`${DIAMOND_VIEW.x} ${DIAMOND_VIEW.y} ${DIAMOND_VIEW.width} ${DIAMOND_VIEW.height}`}
      width={size}
      height={Math.round((size * DIAMOND_VIEW.height) / DIAMOND_VIEW.width)}
      aria-hidden="true"
      focusable="false"
      className={cn("shrink-0 fill-none", className)}
      style={{ stroke: `var(${prefix}-line)`, filter: glowFilter(prefix, glow === "strong") }}
      strokeWidth={width}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {DIAMOND_LINES.map((d) => (
        <path key={d} d={d} vectorEffect="non-scaling-stroke" />
      ))}
    </svg>
  );
}
