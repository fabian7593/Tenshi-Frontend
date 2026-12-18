import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PlatformUsagePage } from "@/features/ai-usage/server";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("aiUsage.nav"))("platform") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <PlatformUsagePage searchParams={searchParams} />;
}
