import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { themeCss } from "@/lib/design/theme-css";
import { NONCE_HEADER } from "@/lib/security/nonce";
import { frontendConfig } from "../../../../../tenshi-web.config";
import { Gallery } from "./gallery";

/** Read at request time: the page must not be baked into the production build. */
export const dynamic = "force-dynamic";

/** The CSS of each template with no color overrides, so the page can show the three looks side by side. */
const templateStyles = () =>
  Object.fromEntries(
    (["neon", "halo", "ink"] as const).map((template) => [
      template,
      themeCss({
        ...frontendConfig.BRAND,
        TEMPLATE: template,
        COLORS: { DARK: {}, LIGHT: {} },
        RADIUS: undefined,
      }),
    ]),
  ) as Record<"neon" | "halo" | "ink", string>;

/** `/dev/components`: development only. In production it answers 404 unless the end-to-end tests ask for it. */
export default async function ComponentsPage() {
  if (process.env.NODE_ENV === "production" && process.env.TENSHI_FRONTEND_COMPONENTS_PAGE !== "1")
    notFound();
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;
  return <Gallery styles={templateStyles()} nonce={nonce} />;
}
