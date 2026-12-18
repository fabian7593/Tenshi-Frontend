import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { SearchParams } from "@/lib/table";
import { PromptsPage } from "@/features/ai-prompts/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("aiPrompts.list"))("title") };
}

export default function Route({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <PromptsPage searchParams={searchParams} />;
}
