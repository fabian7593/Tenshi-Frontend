import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrgConnectAiPage } from "@/features/mcp/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("mcp.nav"))("company") };
}

/** May the people of the company connect their own AI? (its owner and admins). */
export default function OrgConnectAiRoute() {
  return <OrgConnectAiPage />;
}
