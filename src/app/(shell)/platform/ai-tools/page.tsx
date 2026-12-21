import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AiToolsPage } from "@/features/mcp/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("mcp.nav"))("tools") };
}

/** The external MCP servers the agents of the app may use (super admin). */
export default function AiToolsRoute() {
  return <AiToolsPage />;
}
