import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PaymentDetailPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.payments"))("metaTitle") };
}

export default function Route({ params }: { params: Promise<{ id: string }> }) {
  return <PaymentDetailPage params={params} />;
}
