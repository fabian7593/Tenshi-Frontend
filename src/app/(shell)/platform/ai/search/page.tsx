import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SearchPage } from "@/features/ai-prompts/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("aiPrompts.search"))("title") };
}

export default function Route() {
  return <SearchPage />;
}
