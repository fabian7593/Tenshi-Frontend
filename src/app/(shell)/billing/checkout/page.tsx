import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CheckoutPage } from "@/features/billing";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("billing.checkout"))("metaTitle") };
}

export default function Route({
  searchParams,
}: {
  searchParams: Parameters<typeof CheckoutPage>[0]["searchParams"];
}) {
  return <CheckoutPage searchParams={searchParams} />;
}
