import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AgentStartPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.nav"))("agents") };
}

/** The form of one agent and the cap of its run (step 5). */
export default async function AgentStartRoute({ params }: { params: Promise<{ name: string }> }) {
  return <AgentStartPage name={decodeURIComponent((await params).name)} />;
}
