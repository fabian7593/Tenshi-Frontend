import { readFile } from "node:fs/promises";
import path from "node:path";
import { ImageResponse } from "next/og";
import {
  APP_ICON_SIZE,
  DIAMOND_LINES,
  DIAMOND_VIEW,
  appIconSpec,
  type AppIconSpec,
} from "@/lib/design/app-icon";
import { frontendConfig } from "../../../tenshi-web.config";

/**
 * The icon for the home screen of an iPhone or an iPad (`<link rel="apple-touch-icon">`), a PNG of 180 x 180 made at build
 * time from the brand of the app: the diamond with its colors, or its own logo (`BRAND.LOGO`, a file of `/public`).
 * A route and not the icon file of Next.js: Next.js would put that file on every page, and the own domain of a company
 * shows its logo instead (`identityOf`).
 */
export const dynamic = "force-static";

const size = { width: APP_ICON_SIZE, height: APP_ICON_SIZE };

/** The logo of the brand as a data address, or null when the file is not there (the diamond is drawn then). */
async function logoData(spec: Extract<AppIconSpec, { kind: "image" }>): Promise<string | null> {
  try {
    const bytes = await readFile(path.join(process.cwd(), "public", spec.path));
    return `data:${spec.mime};base64,${bytes.toString("base64")}`;
  } catch {
    return null;
  }
}

function Diamond({ line, glow }: { line: string; glow: string }) {
  const width = 112;
  const height = Math.round((width * DIAMOND_VIEW.height) / DIAMOND_VIEW.width);
  const view = `${DIAMOND_VIEW.x} ${DIAMOND_VIEW.y} ${DIAMOND_VIEW.width} ${DIAMOND_VIEW.height}`;
  const lines = (stroke: string, strokeWidth: number) => (
    <g stroke={stroke} strokeWidth={strokeWidth}>
      {DIAMOND_LINES.map((d) => (
        <path key={d} d={d} />
      ))}
    </g>
  );
  return (
    <svg
      viewBox={view}
      width={width}
      height={height}
      fill="none"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* A wide soft line under the sharp one: the glow of the mark (the renderer has no blur) */}
      {lines(/^#[0-9a-f]{6}$/i.test(glow) ? `${glow}8c` : glow, 11)}
      {lines(line, 7)}
    </svg>
  );
}

export async function GET(): Promise<Response> {
  const spec = appIconSpec(frontendConfig.BRAND);
  const logo = spec.kind === "image" ? await logoData(spec) : null;
  const diamond =
    spec.kind === "diamond" ? spec : appIconSpec({ ...frontendConfig.BRAND, LOGO: "diamond" });
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: spec.background,
      }}
    >
      {logo !== null ? (
        // eslint-disable-next-line @next/next/no-img-element -- drawn to a PNG by the renderer, not shown in a page
        <img src={logo} width={120} height={120} alt="" style={{ objectFit: "contain" }} />
      ) : diamond.kind === "diamond" ? (
        <Diamond line={diamond.line} glow={diamond.glow} />
      ) : null}
    </div>,
    { ...size },
  );
}
