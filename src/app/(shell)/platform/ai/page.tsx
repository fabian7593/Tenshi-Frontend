import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlatformAiPage } from "@/features/ai/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("ai.exams"))("metaTitle") };
}

export default function Route() {
  return <PlatformAiPage />;
}
