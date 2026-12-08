import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AdminCouponsPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.platformCoupons"))("title") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  return <AdminCouponsPage searchParams={searchParams} />;
}
