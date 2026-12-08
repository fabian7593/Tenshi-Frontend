import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminPaymentsPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.platformPayments"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Parameters<typeof AdminPaymentsPage>[0]["searchParams"];
}) {
  return <AdminPaymentsPage searchParams={searchParams} />;
}
