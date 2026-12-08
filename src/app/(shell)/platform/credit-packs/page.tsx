import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreditPacksPage } from "@/features/credits";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("credits.platform.packs"))("metaTitle") };
}

export default function Route() {
  return <CreditPacksPage />;
}
