import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PaymentMethodsPage } from "@/features/billing";
import type { SearchParams } from "@/lib/table";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.methods"))("metaTitle") };
}

export default function Route({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <PaymentMethodsPage searchParams={searchParams} />;
}
