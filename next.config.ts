import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/lib/i18n/request.ts");

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  productionBrowserSourceMaps: false,
  reactStrictMode: true,
  // No image optimizer: it needs sharp (libvips is LGPL). Files of the backend are streamed by the web.
  images: { unoptimized: true },
};

export default withNextIntl(nextConfig);
