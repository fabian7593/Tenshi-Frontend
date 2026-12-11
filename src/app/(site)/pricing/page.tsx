import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PricingPage } from "@/features/billing";
import { publicPage } from "@/lib/site";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("billing.pricing");
  return publicPage(t("metaTitle"), t("subtitle"));
}

export default function PricingRoute() {
  return <PricingPage />;
}
