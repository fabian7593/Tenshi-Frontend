import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreditPricesPage } from "@/features/credits";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("credits.platform.prices"))("metaTitle") };
}

export default function Route() {
  return <CreditPricesPage />;
}
