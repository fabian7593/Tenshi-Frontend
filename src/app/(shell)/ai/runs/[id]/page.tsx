import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RunPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.nav"))("runs") };
}

/** One run of an agent, live (step 5). */
export default async function RunRoute({ params }: { params: Promise<{ id: string }> }) {
  return <RunPage id={(await params).id} />;
}
