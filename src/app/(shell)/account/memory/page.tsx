import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MemoryPage } from "@/features/ai-memory/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("aiMemory"))("metaTitle") };
}

export default function Route() {
  return <MemoryPage />;
}
