import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { SubscriptionsAdminPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.admin"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Parameters<typeof SubscriptionsAdminPage>[0]["searchParams"];
}) {
  return <SubscriptionsAdminPage searchParams={searchParams} />;
}
