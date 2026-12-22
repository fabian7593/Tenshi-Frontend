import type { CSSProperties } from "react";
import { BRAND_BACKGROUNDS, brandTokens, normalizeAccent } from "@/lib/design/brand";

type Theme = "light" | "dark";

export interface BrandPreviewLabels {
  group: string;
  menuItem: string;
  menuOther: string;
  heading: string;
  button: string;
  link: string;
  /** The whole line, with the name of the app. */
  powered: string;
}

/**
 * A small copy of the app shell in one theme: the bar with the logo and the name, a menu with its active item, a
 * button and a link, and the "powered by" line unless it is hidden. The theme tokens live on the page root, so the
 * colors of the preview are written inline from the same functions the shell uses (`brandTokens`): what is seen here is
 * what the shell will wear. Without a valid accent it shows the colors of the app.
 */
export function BrandPreview({
  theme,
  name,
  logo,
  accent,
  hidePoweredBy,
  labels,
}: {
  theme: Theme;
  name: string;
  logo: string | null;
  accent: string | null;
  hidePoweredBy: boolean;
  labels: BrandPreviewLabels;
}) {
  const valid = accent === null ? null : normalizeAccent(accent);
  const tokens = valid === null ? null : brandTokens(valid, theme);
  const surface = BRAND_BACKGROUNDS[theme];
  const text = BRAND_BACKGROUNDS[theme === "light" ? "dark" : "light"];
  const fill = tokens?.accent ?? "var(--accent)";
  const onFill = tokens?.["accent-contrast"] ?? "var(--accent-contrast)";
  const soft = tokens?.["accent-soft"] ?? "var(--accent-soft)";
  const frame: CSSProperties = { background: surface, color: text, borderColor: fill };
  return (
    <div
      role="group"
      aria-label={labels.group}
      data-testid={`preview-${theme}`}
      className="flex min-h-[200px] flex-1 overflow-hidden rounded-lg border text-[13px]"
      style={frame}
    >
      <div
        className="flex w-[38%] min-w-0 flex-col gap-3 border-r p-3"
        style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
      >
        <div className="flex min-w-0 items-center gap-2">
          {logo === null ? null : (
            // The logo is served by this web (`/brand/logo/...`), so a plain image keeps the CSP `img-src 'self'`
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={logo}
              alt=""
              width={24}
              height={24}
              className="size-6 shrink-0 object-contain"
            />
          )}
          <span
            className="line-clamp-2 min-w-0 font-semibold [overflow-wrap:anywhere]"
            title={name}
          >
            {name}
          </span>
        </div>
        <div
          className="rounded-md px-2 py-1.5 font-medium"
          style={{ background: soft, boxShadow: `inset 3px 0 0 ${fill}` }}
        >
          {labels.menuItem}
        </div>
        <div className="px-2 py-1.5 opacity-80">{labels.menuOther}</div>
        {hidePoweredBy ? null : (
          <div className="mt-auto text-[11px] leading-tight opacity-80 [overflow-wrap:anywhere]">
            {labels.powered}
          </div>
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col items-start gap-3 p-4">
        <div className="font-display text-base font-semibold">{labels.heading}</div>
        <div
          className="rounded-md px-3 py-1.5 font-semibold"
          style={{ background: fill, color: onFill }}
        >
          {labels.button}
        </div>
        <span
          className="underline decoration-2 underline-offset-4"
          style={{ textDecorationColor: fill }}
        >
          {labels.link}
        </span>
      </div>
    </div>
  );
}
