import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { RunsPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.nav"))("runs") };
}

/** The runs of the agents of the person, the ones that wait for them first (step 5). */
export default function RunsRoute() {
  return <RunsPage />;
}
