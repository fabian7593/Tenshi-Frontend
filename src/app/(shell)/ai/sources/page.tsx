import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SourcesPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.nav"))("sources") };
}

/** What the AI of this space follows (instructions) and reads (sources). */
export default function SourcesRoute() {
  return <SourcesPage />;
}
