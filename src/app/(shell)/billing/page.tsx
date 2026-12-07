import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SubscriptionPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.subscription"))("metaTitle") };
}

export default function Route() {
  return <SubscriptionPage />;
}
