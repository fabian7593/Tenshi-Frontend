import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ConnectAiPage } from "@/features/mcp/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("mcp.nav"))("account") };
}

/** The keys of a person for their own AI (Claude, ChatGPT, Cursor). */
export default function ConnectAiRoute() {
  return <ConnectAiPage />;
}
