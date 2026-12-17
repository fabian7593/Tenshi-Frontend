import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AgentsPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.nav"))("agents") };
}

/** The agents the person may start (step 5). */
export default function AgentsRoute() {
  return <AgentsPage />;
}
