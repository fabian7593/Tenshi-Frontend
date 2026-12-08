import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreditRatesPage } from "@/features/credits";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("credits.platform.rates"))("metaTitle") };
}

export default function Route() {
  return <CreditRatesPage />;
}
