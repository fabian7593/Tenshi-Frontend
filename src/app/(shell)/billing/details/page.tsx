import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { BillingDetailsPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.details"))("metaTitle") };
}

export default function Route() {
  return <BillingDetailsPage />;
}
