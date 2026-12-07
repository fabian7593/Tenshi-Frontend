import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PricingPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.pricing"))("metaTitle") };
}

export default function PricingRoute() {
  return <PricingPage />;
}
