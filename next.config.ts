import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";
import { loadFrontendConfig } from "./src/lib/frontend-config/load";
import { PROXY_BODY_LIMIT } from "./src/lib/body-limit";

const withNextIntl = createNextIntlPlugin("./src/messages/request.ts");

// The configuration file is validated at build and at start; an invalid file stops the process with the paths
// (never values) of the problems.
const loaded = loadFrontendConfig(process.cwd(), process.env);
if (!loaded.ok) {
  const lines = loaded.issues.map((issue) => ` - ${issue.path}: ${issue.problem}`).join("\n");
  throw new Error(`Invalid tenshi-frontend-config.json:\n${lines}`);
}

// A second build folder lets the tests and the preview build without touching the one a running `next dev` uses
const distDir = /^\.next-[a-z0-9-]{1,24}$/.test(process.env.TENSHI_FRONTEND_DIST_DIR ?? "")
  ? (process.env.TENSHI_FRONTEND_DIST_DIR as string)
  : ".next";

const nextConfig: NextConfig = {
  distDir,
  env: { TENSHI_FRONTEND_CONFIG: JSON.stringify(loaded.config) },
  output: "standalone",
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  reactStrictMode: true,
  // No image optimizer: it needs sharp (libvips is LGPL). Files of the backend are streamed by the web.
  images: { unoptimized: true },
  // The build checks only the app (tsconfig.build.json): the image has no e2e, test or scripts folder
  typescript: { tsconfigPath: "tsconfig.build.json" },
  // A file of up to 20 MB goes through the proxy whole (Next cuts a body over 10 MB by default)
  experimental: { proxyClientMaxBodySize: PROXY_BODY_LIMIT },
};

export default withNextIntl(nextConfig);
