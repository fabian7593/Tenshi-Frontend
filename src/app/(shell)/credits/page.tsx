import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreditsPage } from "@/features/credits";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("credits.wallet"))("metaTitle") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <CreditsPage searchParams={searchParams} />;
}
