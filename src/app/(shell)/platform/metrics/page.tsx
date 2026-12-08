import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { MetricsPage } from "@/features/metrics";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("metrics"))("metaTitle") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <MetricsPage searchParams={searchParams} />;
}
