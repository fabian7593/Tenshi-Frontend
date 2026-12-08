import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import type { SearchParams } from "@/lib/table";
import { PaymentsPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.payments"))("metaTitle") };
}

export default function Route({ searchParams }: { searchParams: Promise<SearchParams> }) {
  return <PaymentsPage searchParams={searchParams} />;
}
