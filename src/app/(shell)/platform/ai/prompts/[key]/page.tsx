import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PromptPage } from "@/features/ai-prompts/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("aiPrompts.list"))("title") };
}

export default async function Route({ params }: { params: Promise<{ key: string }> }) {
  return <PromptPage promptKey={(await params).key} />;
}
