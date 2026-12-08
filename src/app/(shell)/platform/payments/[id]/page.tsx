import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPaymentDetailPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.platformPayments"))("title") };
}

export default async function Route({ params }: { params: Promise<{ id: string }> }) {
  return <AdminPaymentDetailPage id={(await params).id} />;
}
