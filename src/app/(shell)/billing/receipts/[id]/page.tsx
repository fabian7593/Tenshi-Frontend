import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ReceiptDetailPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.receipts"))("metaTitle") };
}

export default function Route({ params }: { params: Promise<{ id: string }> }) {
  return <ReceiptDetailPage params={params} />;
}
