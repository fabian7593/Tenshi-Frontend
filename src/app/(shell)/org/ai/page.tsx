import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { OrgAiPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.page"))("title") };
}

export default function OrgAiRoute() {
  return <OrgAiPage />;
}
