import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MyUsagePage } from "@/features/ai-usage/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("aiUsage"))("metaTitle") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MyUsagePage searchParams={searchParams} />;
}
